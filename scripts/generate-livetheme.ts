/**
 * Emit a stylesheet that reproduces a Material Color Utilities scheme entirely in
 * CSS, computed live from one `--m3v-source` custom property. No JS at runtime, no
 * trigonometry, so it runs in both Firefox and Chromium.
 *
 *   node scripts/generate-livetheme.ts <variants> --dump
 *   uv run scripts/livetheme-search.py            # fits the dumped curves
 *   node scripts/generate-livetheme.ts <variants>
 *
 * <variants> is a space-separated list, and blank means all of them -- the same
 * spelling the CI workflow takes. More than one runs a child process each.
 *
 * The search is slow and memory-hungry, so in practice CI runs it (see
 * .github/workflows/livetheme.yaml) and publishes the fits as an artifact. To emit
 * from a downloaded copy without re-running anything:
 *
 *   node scripts/generate-livetheme.ts <variant> \
 *     --fits ~/Downloads/livetheme-fits.json
 *
 * --fits can repeat, e.g. with runs searched at role_target 6, 3 and 12: the first
 * supplies the palette layer, and every one offers candidates for each role curve.
 * LAMBDA (default 4) is the price of accuracy in bytes; see livetheme-tune.ts.
 *
 * The dump/search/emit cycle repeats until `--dump` reports nothing left: curves
 * come in layers, and each layer has to be fitted against what CSS will really
 * compute for the layer above it rather than against MCU's exact value. Getting
 * that backwards silently bakes in an error the next layer cannot see.
 *
 * This file doesn't search for formulas: those come from livetheme-search.py. What is
 * left here is the part that is structure rather than curve, like MCU's piecewise hue
 * rotations, which are lookup tables rather than functions, and the final tuning of
 * each fitted formula against the same data (livetheme-tune.ts). Every expression is
 * printed through livetheme-expr.ts, which simplifies it as a tree.
 *
 * Load-bearing details, each one a bug that actually happened:
 *  - Hues are angles. Every mean, spread and comparison goes through cos/sin; plain
 *    arithmetic on wrapped degrees destroys anything near +-180.
 *  - MCU's hue tables are indexed on HCT hue, but CSS only exposes the OK hue. Which
 *    model applies and where it steps are HCT questions; the value emitted per
 *    segment is an OK-hue question. Conflating them pins a near-grey palette to one
 *    fixed tint.
 *  - A relative colour inherits its origin's alpha, so the final colour resets it.
 */
import { writeFile, readFile, mkdir } from "node:fs/promises";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import {
  DynamicScheme,
  Hct,
  Variant,
  type DynamicColor,
} from "@ktibow/material-color-utilities-nightly";
import { colors } from "../src/lib/etc/colors.ts";
import { tune } from "./livetheme-tune.ts";
import { channel, factor, tidy } from "./livetheme-expr.ts";

const VARIANTS: Record<string, [Variant, "2021" | "2025"]> = {
  tonalspot2021: [Variant.TONAL_SPOT, "2021"],
  tonalspot2025: [Variant.TONAL_SPOT, "2025"],
  vibrant2021: [Variant.VIBRANT, "2021"],
  vibrant2025: [Variant.VIBRANT, "2025"],
  expressive2021: [Variant.EXPRESSIVE, "2021"],
  expressive2025: [Variant.EXPRESSIVE, "2025"],
  rainbow2021: [Variant.RAINBOW, "2021"],
  fruitsalad2021: [Variant.FRUIT_SALAD, "2021"],
  neutral2021: [Variant.NEUTRAL, "2021"],
  neutral2025: [Variant.NEUTRAL, "2025"],
};

// Positional args are variant names, everything else is a flag. Walking the list
// beats find()+indexOf, which resolved a repeated token to its first occurrence.
const names: string[] = [];
const flags: string[] = [];
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a === "--fits") flags.push(a, process.argv[++i] ?? "");
  else if (a.startsWith("--")) flags.push(a);
  else names.push(a);
}
// So the CI matrix can fan out over the variants without keeping its own copy of the
// list; adding one here is then the only edit needed.
if (flags.includes("--list")) {
  console.log(Object.keys(VARIANTS).join(" "));
  process.exit(0);
}
const dumping = flags.includes("--dump");
// No variants named means all of them, same as the CI's blank `variants` input.
const requested = names.length ? names : Object.keys(VARIANTS);
const unknown = requested.filter((v) => !(v in VARIANTS));
if (unknown.length) {
  console.error(
    `unknown variant${unknown.length > 1 ? "s" : ""} ${unknown.join(" ")}; ` +
      `known: ${Object.keys(VARIANTS).join(" ")}`,
  );
  process.exit(1);
}

// One child process per variant rather than a loop in here: palInfo, entries, curves
// and HOIST are module-level and accumulate, so a second variant in the same process
// would hoist its expressions against the first one's. A child also keeps a variant
// that exits nonzero from taking the rest of the run with it.
if (requested.length > 1) {
  const { spawnSync } = await import("node:child_process");
  const CURVES = new URL("../build/livetheme-curves.json", import.meta.url);
  const merged: any[] = [];
  const failed: string[] = [];
  for (const v of requested) {
    const r = spawnSync(process.execPath, [...process.execArgv, process.argv[1], v, ...flags], {
      stdio: "inherit",
    });
    if (r.status !== 0) {
      failed.push(v);
      continue;
    }
    // Each child writes the dump with only its own curves, so collect before the next
    // one overwrites it. Ids are namespaced by variant, so the merge is just a concat.
    if (dumping) merged.push(...JSON.parse(await readFile(CURVES, "utf8")));
  }
  if (dumping) {
    await mkdir(new URL("../build/", import.meta.url), { recursive: true });
    await writeFile(CURVES, JSON.stringify(merged));
    console.log(`${merged.length} curves to fit across ${requested.length - failed.length}`);
  }
  if (failed.length) {
    console.error(`failed: ${failed.join(" ")}`);
    process.exit(1);
  }
  process.exit(0);
}
const variant = requested[0];
const [VAR, SPEC] = VARIANTS[variant];
const scheme = (hct: Hct, isDark: boolean) =>
  new DynamicScheme({
    sourceColorHct: hct,
    variant: VAR,
    contrastLevel: 0,
    isDark,
    specVersion: SPEC,
  });

const ROLES = colors.filter(
  (c) => !c.name.includes("dim") && !c.name.includes("bright") && !c.name.includes("fixed"),
);

const DEG_TO_RAD = Math.PI / 180;
const PRECISION = 4;

// --- numbers and angles ------------------------------------------------------
/** A fitted angle whose cosine prints as ".9999" is carrying rounding noise. */
const n = (x: number) => {
  const r = Math.round(x);
  if (Math.abs(x - r) < 0.5 * 10 ** -PRECISION) x = r;
  return (+x.toFixed(PRECISION)).toString().replace(/^0\./, ".").replace(/^-0\./, "-.");
};
const mul = (k: number, expr: string) => {
  const t = n(k);
  return t === "0" ? "0" : t === "1" ? expr : t === "-1" ? `-1*${expr}` : `${t}*${expr}`;
};
/** the two channel expressions of a 2-D rotation by `deg`, unit factors folded */
const rot = (deg: number): [string, string] => {
  const c = Math.cos(deg * DEG_TO_RAD),
    s = Math.sin(deg * DEG_TO_RAD);
  const half = (kc: number, ks: number, x: string, y: string, sign: number) => {
    const l = mul(kc, x),
      r = mul(ks, y);
    if (r === "0") return l;
    if (l === "0") return sign < 0 ? `-1*${r}` : r;
    return `${l} ${sign < 0 ? "-" : "+"} ${r}`;
  };
  return [half(c, s, "a", "b", -1), half(s, c, "a", "b", +1)];
};
const circularDiff = (a: number, b: number) => ((((a - b) % 360) + 540) % 360) - 180;
const circularMean = (arr: number[]) => {
  let c = 0,
    s = 0;
  for (const v of arr) {
    c += Math.cos(v * DEG_TO_RAD);
    s += Math.sin(v * DEG_TO_RAD);
  }
  return Math.atan2(s, c) / DEG_TO_RAD;
};
/** length of the shortest arc containing every sample */
const circularSpread = (arr: number[]) => {
  if (!arr.length) return 0;
  const m = circularMean(arr);
  let lo = 0,
    hi = 0;
  for (const v of arr) {
    const d = circularDiff(v, m);
    lo = Math.min(lo, d);
    hi = Math.max(hi, d);
  }
  return hi - lo;
};

// --- colour ------------------------------------------------------------------
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const argbToOklch = (argb: number): [number, number, number] => {
  const R = lin(((argb >> 16) & 255) / 255),
    G = lin(((argb >> 8) & 255) / 255),
    B = lin((argb & 255) / 255);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const Bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, Bb), (Math.atan2(Bb, A) / DEG_TO_RAD + 360) % 360];
};

// --- evaluating a fitted expression -----------------------------------------
// Each layer is fitted against what CSS will really compute for the layer above it,
// which means evaluating the previous layer's expression HERE, in JS, with exactly
// CSS's semantics. Two traps: the CSS names are bare (`min`, not `Math.min`), and
// CSS round(x, step) is "nearest multiple of step" while a naive port rounds to
// decimal places. Getting either wrong silently fits the next layer against a
// function the browser will never produce.
const CSS_FNS = {
  min: Math.min,
  max: Math.max,
  abs: Math.abs,
  sign: Math.sign,
  hypot: Math.hypot,
  round: (x: number, step = 1) => Math.round(x / step) * step,
  clamp: (lo: number, v: number, hi: number) => Math.min(Math.max(v, lo), hi),
};
const evalCss = (expr: string, names: string[]) => {
  const fns = Object.keys(CSS_FNS);
  const fn = new Function(...fns, ...names, `return ${expr}`);
  const impls = fns.map((k) => (CSS_FNS as any)[k]);
  return (...vals: number[]) => fn(...impls, ...vals) as number;
};

// --- piecewise hue as arcs on the unit circle --------------------------------
/** m bounds -> m arcs; the first and last segments are one wrapped arc */
const toArcs = (bounds: number[], val: number[]) => {
  const m = bounds.length;
  if (m === 0) return [{ v: val[0], all: true } as const];
  const arcs = [{ lo: bounds[m - 1], hi: bounds[0], v: circularMean([val[0], val[m]]) }];
  for (let i = 0; i < m - 1; i++) arcs.push({ lo: bounds[i], hi: bounds[i + 1], v: val[i + 1] });
  if (arcs.length === 1 || circularSpread(arcs.map((a) => a.v)) < 2)
    return [{ v: circularMean(arcs.map((a) => a.v)), all: true } as const];
  return arcs;
};
/** the arcs must tile the circle exactly once, or a swatch gets two rotations */
const checkPartition = (arcs: any[], label: string) => {
  if (arcs.length === 1 && (arcs[0] as any).all) return;
  let worst = 0;
  for (let h = 0; h < 360; h += 0.5) {
    const side = (t: number) => {
      const d = (((h - t) % 360) + 360) % 360;
      return d > 0 && d < 180 ? 1 : 0;
    };
    const box = (lo: number, hi: number) => Math.max(0, Math.min(1, side(lo) - side(hi)));
    let sum = 0;
    for (const a of arcs) {
      const len = (((a.hi - a.lo) % 360) + 360) % 360;
      if (len <= 170) sum += box(a.lo, a.hi);
      else {
        const mid = (a.lo + len / 2) % 360;
        sum += box(a.lo, mid) + box(mid, a.hi);
      }
    }
    worst = Math.max(worst, Math.abs(sum - 1));
  }
  if (worst > 0.01) console.warn(`  !! ${label}: arcs sum to 1 +- ${worst.toFixed(2)}`);
};

// --- sampling ----------------------------------------------------------------
const PALETTES = [
  "primaryPalette",
  "secondaryPalette",
  "tertiaryPalette",
  "neutralPalette",
  "neutralVariantPalette",
  "errorPalette",
] as const;
/** readable half of a curve id, e.g. "primary" in ".../palette/primary/light/gamut" */
const PALETTE_NAME: Record<string, string> = {
  primaryPalette: "primary",
  secondaryPalette: "secondary",
  tertiaryPalette: "tertiary",
  neutralPalette: "neutral",
  neutralVariantPalette: "neutral-variant",
  errorPalette: "error",
};
// The one place brevity is worth having: this ends up in the emitted custom property
// name (--hpl and friends), repeated once per role, so it is paying for itself.
const CSS_KEY: Record<string, string> = {
  primaryPalette: "p",
  secondaryPalette: "s",
  tertiaryPalette: "t",
  neutralPalette: "n",
  neutralVariantPalette: "v",
  errorPalette: "e",
};

// HCT gives grey a hue (about 209) because CAM16 sees neutral grey as slightly tinted.
// In OK, grey has none, so a near-grey source would take whatever hue its rounding
// gave it. A constant offset in (a,b) before normalising stands in for that tint: it
// gives pure grey MCU's hue and halves the hue error of near-greys (19 -> 9 deg rms).
const GREY = [-0.0025, -0.0016];
const okSource = (argb: number) => {
  const [L, C, H] = argbToOklch(argb);
  const a = C * Math.cos(H * DEG_TO_RAD) + GREY[0],
    b = C * Math.sin(H * DEG_TO_RAD) + GREY[1];
  return [L, Math.hypot(a, b), Math.atan2(b, a) / DEG_TO_RAD];
};
const SOURCES: { hct: Hct; hctH: number; okL: number; okC: number; okH: number }[] = [];
for (let h = 0; h < 360; h += 2)
  for (const [c, t] of [
    [15, 50],
    [30, 45],
    [45, 50],
    [65, 55],
    [90, 50],
    [45, 70],
    [6, 50],
  ]) {
    const hct = Hct.from(h, c, t);
    if (Math.abs(circularDiff(hct.hue, h)) > 1.5) continue;
    const ok = okSource(hct.toInt());
    SOURCES.push({ hct, hctH: hct.hue, okL: ok[0], okC: ok[1], okH: ok[2] });
  }
// A hue-ordered spine for locating breakpoints. The pooled SOURCES array is ordered by
// (hue, chroma, tone), so consecutive entries jump around in OK hue.
const SPINE = Array.from({ length: 1440 }, (_, i) => {
  const hct = Hct.from((i * 360) / 1440, 50, 50);
  return { hct, hctH: hct.hue, okH: okSource(hct.toInt())[2] };
});
const SCHEMES = {
  light: SOURCES.map((s) => scheme(s.hct, false)),
  dark: SOURCES.map((s) => scheme(s.hct, true)),
};
const SPINE_SCHEMES = {
  light: SPINE.map((s) => scheme(s.hct, false)),
  dark: SPINE.map((s) => scheme(s.hct, true)),
};

/**
 * Circular moving average in hue: for each sample, the mean of every sample within
 * `halfWidth` degrees of it. Wrap-aware, and it does not assume the samples arrive in
 * hue order (they arrive ordered by hue, then chroma, then tone).
 */
const smoothOverHue = (values: number[], hues: number[], halfWidth: number) => {
  const order = hues.map((h, i) => [h, i] as const).sort((x, y) => x[0] - y[0]);
  const sortedHues = order.map((o) => o[0]);
  const sortedValues = order.map((o) => values[o[1]]);
  const n = order.length;
  const out = new Array<number>(n);
  for (let k = 0; k < n; k++) {
    let sum = 0,
      count = 0;
    for (let d = -1; d <= 1; d += 2)
      for (let step = d < 0 ? 0 : 1; ; step++) {
        const j = (((k + d * step) % n) + n) % n;
        if (step > 0 && Math.abs(circularDiff(sortedHues[j], sortedHues[k])) > halfWidth) break;
        sum += sortedValues[j];
        count++;
        if (step > n / 2) break;
      }
    out[order[k][1]] = sum / count;
  }
  return out;
};

/** the cusp: OkLab L of the most colourful tone still reaching `chroma` */
const tMaxCL = (hue: number, chroma: number) => {
  let tone = 100,
    best = Hct.from(hue, chroma, tone);
  while (best.chroma < chroma && tone > 0) {
    tone -= 1;
    const c = Hct.from(hue, chroma, tone);
    if (best.chroma < c.chroma) best = c;
  }
  return argbToOklch(best.toInt())[0];
};

// --- fits --------------------------------------------------------------------
type Fit = { css: string; dE: number; target: number };
// The fits are a build output, not a source: they are produced by CI (see
// .github/workflows/livetheme.yaml) and published as an artifact. Point --fits at a
// downloaded copy to emit locally, e.g. --fits ~/Downloads/livetheme-fits.json.
// --fits may be given more than once, e.g. fits searched at different role targets.
// The first one supplies the palette layer; every one of them offers role candidates,
// which are re-tuned against the palette layer actually in use (see livetheme-tune.ts).
const fitsPaths: URL[] = [];
for (let i = 2; i < process.argv.length; i++)
  if (process.argv[i] === "--fits" && process.argv[i + 1])
    fitsPaths.push(new URL(process.argv[++i], `file://${process.cwd()}/`));
if (!fitsPaths.length) fitsPaths.push(new URL("../build/livetheme-fits.json", import.meta.url));
const FIT_SETS: Record<string, Fit>[] = await Promise.all(
  fitsPaths.map(async (u) => JSON.parse(await readFile(u, "utf8").catch(() => "{}"))),
);
const FITS = FIT_SETS[0];

// --- tuning fits -------------------------------------------------------------
// Price of accuracy, in bytes per unit of a curve's error (OKLab x 1000). Every role
// curve stops giving up digits and terms at this same price; see livetheme-tune.ts.
const LAMBDA = +(process.env.LAMBDA ?? 4);
const PALETTE_WEIGHT = +(process.env.PALETTE_WEIGHT ?? 10);
// Tuning is the slow part, and pure: same tuner, data and price, same answer. So it is
// cached in build/, keyed on all of those, and editing the emitter costs seconds.
const { createHash } = await import("node:crypto");
const TUNER = await Promise.all(
  ["./livetheme-tune.ts", "./livetheme-expr.ts"].map((f) =>
    readFile(new URL(f, import.meta.url), "utf8"),
  ),
);
const CACHE_URL = new URL(`../build/livetheme-tune/${variant}.json`, import.meta.url);
const CACHE: Record<string, any> = JSON.parse(await readFile(CACHE_URL, "utf8").catch(() => "{}"));
process.on("exit", () => {
  mkdirSync(new URL("../build/livetheme-tune/", import.meta.url), { recursive: true });
  writeFileSync(CACHE_URL, JSON.stringify(CACHE));
});
let usesH = false;
const HUE_DIGITS = 1;
const curves: any[] = [];
/** record a curve for the search, or return the expression already found for it */
const curve = (
  id: string,
  vars: Record<string, number[]>,
  y: number[],
  w: number[],
  scale: number,
  target: number,
  maxsize: number,
) => {
  const key = `${variant}/${id}`;
  if (FITS[key]) {
    let candidates = FIT_SETS.map((f) => f[key]?.css).filter((c): c is string => !!c);
    if (id.startsWith("role/")) {
      const kind = id.split("/").at(-1);
      const data = createHash("sha256")
        .update(JSON.stringify([kind, vars, y, w, scale]))
        .digest("hex");
      const pool = POOL.get(data) ?? new Set<string>();
      POOL.set(data, pool);
      if (pooling) {
        candidates.forEach((c) => pool.add(c));
        return "0";
      }
      candidates = [...pool].sort();
    }
    // The trivial answers are candidates too: a constant, or for an angle, nothing.
    const angle = id.endsWith("/hue") || id.endsWith("/correction");
    candidates.push(angle ? "0" : ".5");
    // Angles are searched in degrees but used in radians, so tune them in radians:
    // the conversion folds into the constants instead of being printed every time.
    if (angle) {
      candidates = candidates.map((c) => tidy(`${DEG_TO_RAD}*(${c})`));
      y = y.map((v) => v * DEG_TO_RAD);
      scale /= DEG_TO_RAD;
    }
    // A hue offset of exactly zero saves the whole rotation, both channels of it.
    const overhead = id.endsWith("/hue") ? (css: string) => (css === "0" ? 0 : 24) : undefined;
    // A palette curve is printed once but every role drawn from it inherits its error.
    const lambda = id.startsWith("palette/") ? LAMBDA * PALETTE_WEIGHT : LAMBDA;
    const hash = createHash("sha256")
      .update(JSON.stringify([TUNER, candidates, vars, y, w, scale, lambda, !!overhead]))
      .digest("hex");
    const t = (CACHE[hash] ??= tune(candidates, { vars, y, w, scale }, lambda, overhead));
    if (!t) throw new Error(`${key}: no candidate could be evaluated`);
    return t.css;
  }
  // roles come through twice (see POOL); dump them once
  if (!id.startsWith("role/") || pooling)
    curves.push({ id: key, vars, y, w, scale, target, maxsize });
  return null;
};
// Byte budgets differ by layer because the expressions are emitted a different
// number of times: 12 palette expressions in a stylesheet against ~120 role ones, so
// a palette curve can afford to be longer. It is not larger still because PySR runs
// every candidate through sympy, which recurses per node and blows the stack well
// before 120 -- and the long smooth palette curves are served by the least-squares
// candidate anyway, which is built outside the search and is not bound by this.
const PALETTE_SIZE = 60;
const ROLE_SIZE = 45;
// How accurate a role curve has to be before the search takes the shortest answer.
const ROLE_TARGET = +(process.env.ROLE_TARGET ?? 6);

// --- palettes ----------------------------------------------------------------
// MCU's rotations are piecewise-constant in HCT hue. Rather than transcribe the
// tables (they move between spec versions and a stale copy fails silently), recover
// them by scanning the spine and cutting wherever the rotation steps.
/**
 * Where a fixed HCT hue lands in OK hue, as a function of the source's OK chroma
 * (alpha) and lightness (l): sampled over colours that really have that HCT hue and
 * tuned like any other curve. A pale colour's boundary sits degrees away from a vivid
 * one's, and depends on lightness where a vivid one's barely does.
 */
const BOUNDARY_LAMBDA = 20; // bytes per degree of boundary error
const boundaryCurve = (hctHue: number, okAt: number) => {
  const C: number[] = [],
    L: number[] = [],
    y: number[] = [];
  for (let c = 6; c <= 100; c += 4)
    for (let t = 15; t <= 92; t += 3) {
      const hct = Hct.from(hctHue, c, t);
      if (Math.abs(hct.chroma - c) > 2 || Math.abs(circularDiff(hct.hue, hctHue)) > 0.5) continue;
      // the source as CSS sees it, grey offset and all
      const [l, ch, h] = okSource(hct.toInt());
      C.push(ch);
      L.push(l);
      y.push(okAt + circularDiff(h, okAt));
    }
  const at = n(+okAt.toFixed(1));
  if (y.length < 8) return at;
  const t = tune(
    [`${at} + 10*alpha + 1*l + 10*alpha*l + 10*alpha*alpha`, `${at} + 10*alpha + 1*l`, at],
    { vars: { alpha: C, l: L }, y, w: y.map(() => 1), scale: 1 },
    BOUNDARY_LAMBDA,
  );
  return t?.css ?? at;
};
// --- the tone system ---------------------------------------------------------
// Every role in MCU is palette.tone(T). scripts/livetheme-tone.json is that as CSS: L,
// K (chroma, before the gamut) and D (a hue turn) in the palette's unit hue (a,b), its
// chroma c = C/100 (capped at 1.2) and l = T/100; and `edge`, the sRGB gamut edge at
// lightness l as a min over sides d(l)/(p*a + q*b). scripts/fit-livetheme-tone.ts
// makes it. A 2021 variant is drawn entirely from it: its tones are constants, so each
// role is one line naming a palette and a tone. 2025 chooses tones by rules that jump
// with hue, and there per-role fits still come out ahead.
const TONE_DATA: { L: string; K: string; D: string; edge: string } = JSON.parse(
  readFileSync(new URL("./livetheme-tone.json", import.meta.url), "utf8"),
);
const TONE = variant.endsWith("2021") ? TONE_DATA : null;
// How far outside sRGB the shared tone, unclipped, puts a palette of unit hue (a,b),
// chroma c = C/100 at tone t = T/100: the chroma, in dE, that would have to go.
const toneJs = Object.fromEntries(
  (["L", "K", "D"] as const).map((k) => [k, evalCss(TONE_DATA[k], ["a", "b", "c", "l"])]),
);
const inSrgb = (L: number, x: number, y: number) => {
  const l = (L + 0.3963377774 * x + 0.2158037573 * y) ** 3,
    m = (L - 0.1055613458 * x - 0.0638541728 * y) ** 3,
    s = (L - 0.0894841775 * x - 1.291485548 * y) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].every((v) => v > -1e-4 && v < 1 + 1e-4);
};
const overshoot = (a: number, b: number, c: number, t: number) => {
  const k = toneJs.K(a, b, c, t),
    d = toneJs.D(a, b, c, t),
    L = toneJs.L(a, b, c, t);
  const x = k * (a - b * d),
    y = k * (b + a * d);
  let lo = 0,
    hi = 1;
  if (inSrgb(L, x, y)) return 0;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (inSrgb(L, x * mid, y * mid)) lo = mid;
    else hi = mid;
  }
  return 100 * Math.hypot(x, y) * (1 - lo);
};
let clips = false;
// A palette's chroma/1.2, as its alpha. A constant is rounded to 4 places, a hundredth
// of a unit of MCU chroma; no more is meaningful.
const alphaOf = (c: string) =>
  NUM.test(c) ? String(+(+c / 1.2).toFixed(4)).replace(/^0\./, ".") : channel(`(${c})/1.2`);
const shortHex = (argb: number) => {
  const h = (argb & 0xffffff).toString(16).padStart(6, "0");
  return "#" + (/^(.)\1(.)\2(.)\3$/.test(h) ? h[0] + h[2] + h[4] : h);
};
// a palette's chroma belongs to the palette, not to any one role: fitted once
const palChroma = new Map<string, string>();
// a constant, or a fit in the palette's hue as CSS computes it
const fitPalette = (palette: any, y: number[], scale: number) => {
  if (y.every((v) => Math.abs(v - y[0]) < 1e-4)) return n(+y[0].toFixed(3));
  const terms = ["a", "b", "a*b", "a*a", "a*a*b", "a*a*a", "a*b*b", "b*b*b"];
  const mean = y.reduce((t, v) => t + v, 0) / y.length;
  const cand = [mean.toFixed(3), ...terms.map((m) => `.01*${m}`)].join(" + ");
  const vars = { a: palette.hu.a, b: palette.hu.b };
  return tune([cand], { vars, y, w: palette.wPal, scale }, LAMBDA)!.css;
};
const palInfo = new Map<string, any>();
// MCU often uses the same palette in light and dark (always, in 2021). Then the dark
// one is the light one: fitted once, emitted once, and its roles can share text.
const samePalette = (p: string) =>
  [SCHEMES, SPINE_SCHEMES].every((set) =>
    set.light.every((l: any, i) => {
      const d = (set.dark[i] as any)[p];
      return d.hue === l[p].hue && d.chroma === l[p].chroma;
    }),
  );
for (const mode of ["light", "dark"] as const) {
  for (const p of PALETTES) {
    const key = `${CSS_KEY[p]}${mode[0]}`;
    if (mode === "dark" && samePalette(p)) {
      palInfo.set(key, palInfo.get(`${CSS_KEY[p]}l`));
      continue;
    }
    const curveName = `${PALETTE_NAME[p]}/${mode}`;
    const palOkSpine = SPINE_SCHEMES[mode].map(
      (s) => argbToOklch((s as any)[p].keyColor.toInt())[2],
    );
    const palHctSpine = SPINE_SCHEMES[mode].map((s) => (s as any)[p].hue as number);
    const relHct = palHctSpine.map((v, i) => circularDiff(v, SPINE[i].hctH));
    const relOk = palOkSpine.map((v, i) => circularDiff(v, SPINE[i].okH));

    // WHICH model, and WHERE it steps, are HCT questions -- that is where MCU
    // defines the table. Deciding this in OK hue fails for a near-grey palette:
    // neutral is chroma 6, so its key colour's OK hue is erratic and the comparison
    // picks "fixed hue", pinning every source to one tint.
    const absolute = circularSpread(palHctSpine) < circularSpread(relHct);
    const stepSeries = absolute ? palHctSpine : relHct;
    // ...but the VALUE emitted per segment is what CSS evaluates, so it is measured
    // in OK hue. Residual drift inside a segment is what the correction is for.
    const emitSeries = absolute ? palOkSpine : relOk;

    const cuts: number[] = [];
    for (let i = 1; i < SPINE.length; i++)
      if (Math.abs(circularDiff(stepSeries[i], stepSeries[i - 1])) > 4) cuts.push(i);
    const bounds = cuts.map((i) => SPINE[i].okH);
    const hctBounds = cuts.map((i) => SPINE[i].hctH);
    const segs: number[] = [];
    {
      const edges = [0, ...cuts, SPINE.length];
      for (let b = 0; b < edges.length - 1; b++)
        segs.push(circularMean(emitSeries.slice(edges[b], edges[b + 1])));
    }

    const arcs = toArcs(bounds, segs);
    checkPartition(arcs as any, `${variant} ${key}`);
    // The table as CSS evaluates it: a start value plus one step per boundary.
    // MCU places each boundary at a fixed HCT hue, and the OK hue of a fixed HCT hue
    // moves with chroma and tone -- by tens of degrees for a pale or dark source. A
    // step at one fixed OK hue therefore sends sources near a boundary to the wrong
    // side, a whole rotation off. So each threshold is a plane in the source's OK
    // chroma and lightness, both of which the relative colour exposes (alpha and l).
    let table: { start: number; steps: { delta: number; thr: string }[] } | null = null;
    if (!(arcs.length === 1 && (arcs[0] as any).all)) {
      const lo360 = (x: number) => ((x % 360) + 360) % 360;
      const round = (x: number) => +x.toFixed(HUE_DIGITS);
      const sorted = [...arcs].sort((x: any, y: any) => lo360(x.lo) - lo360(y.lo)) as any[];
      const values = sorted.map((r) => round(r.v));
      const start = values.at(-1)!;
      table = {
        start,
        steps: sorted.map((r, i) => ({
          delta: round(circularDiff(values[i], i ? values[i - 1] : start)),
          thr: boundaryCurve(hctBounds[bounds.indexOf(r.lo)], lo360(r.lo)),
        })),
      };
    }
    const thrFns = (table?.steps ?? []).map((st) => evalCss(st.thr, ["alpha", "l"]));
    const tableHue = (s: (typeof SOURCES)[number]) => {
      const H = ((s.okH % 360) + 360) % 360;
      let v = table!.start;
      for (const [k, st] of table!.steps.entries()) {
        const t = thrFns[k](s.okC, s.okL);
        v += st.delta * Math.min(Math.max((H - t) * 1000, 0), 1);
      }
      return absolute ? v : s.okH + v;
    };
    const single = (arcs[0] as any).v as number;
    let hueCss = SOURCES.map((s) => (table ? tableHue(s) : absolute ? single : s.okH + single));
    const palOk = SCHEMES[mode].map((s) => argbToOklch((s as any)[p].keyColor.toInt())[2]);
    // A sample the table still sends a long way off can't be repaired downstream, so
    // keep it out of the fits; the browser check still counts it.
    const wPal = SOURCES.map((_, i) => (Math.abs(circularDiff(palOk[i], hueCss[i])) > 20 ? 0 : 1));
    const unit = {
      a: hueCss.map((h) => Math.cos(h * DEG_TO_RAD)),
      b: hueCss.map((h) => Math.sin(h * DEG_TO_RAD)),
    };

    // correction: the smooth part of the residual, as a function of the source's own
    // chroma and lightness, both of which the relative-colour context exposes
    let corrCss: string | null = null;
    const d = SOURCES.map((_, i) => circularDiff(palOk[i], hueCss[i]));
    if (circularSpread(d) < 45) {
      corrCss = curve(
        `palette/${curveName}/correction`,
        { ...unit, c: SOURCES.map((s) => s.okC), sl: SOURCES.map((s) => s.okL) },
        d,
        wPal.map((x, i) => (Math.abs(d[i]) > 20 ? 0 : x)),
        0.1 * DEG_TO_RAD * 1000,
        0.6,
        PALETTE_SIZE,
      );
      if (corrCss === "0") corrCss = null;
      if (corrCss) {
        // tuned in radians, see curve()
        const f = evalCss(corrCss, ["a", "b", "c", "sl"]);
        hueCss = hueCss.map(
          (h, i) => h + (1 / DEG_TO_RAD) * f(unit.a[i], unit.b[i], SOURCES[i].okC, SOURCES[i].okL),
        );
      }
    }

    // the gamut cusp, packed into the palette colour's L channel and read back by
    // every role drawn from this palette
    const hu = {
      a: hueCss.map((h) => Math.cos(h * DEG_TO_RAD)),
      b: hueCss.map((h) => Math.sin(h * DEG_TO_RAD)),
    };
    // Smooth the cusp before fitting it. tMaxC is a greedy integer walk down the tone
    // scale, so its output jitters by ~12 dE between neighbouring hues -- noise from
    // the search procedure, not a property of the gamut. Fitting it raw meant no model
    // could get near the stated target, because the target was below the noise in the
    // data; it also fed that jitter to every role as their `l` input. This value is a
    // FEATURE, never emitted as a colour, so the trend is all anyone wants from it.
    const gamRawJittery = SCHEMES[mode].map((s) => tMaxCL((s as any)[p].hue, (s as any)[p].chroma));
    const gamRaw = smoothOverHue(gamRawJittery, hueCss, 6);
    // The target here is advisory, not a quality bar. This value is never emitted as
    // a colour: it is packed into the palette colour's L channel so that every role
    // expression has a cusp-shaped signal to read, and the roles below are then
    // fitted against WHAT THIS EXPRESSION PRODUCES rather than against MCU's exact
    // cusp. So a loose fit costs accuracy only insofar as it discards information the
    // roles needed; it does not add error of its own. Judge it by the final dE.
    // (drawn from the shared tone, a 2021 variant's roles never read it)
    const gamCss = TONE
      ? null
      : curve(`palette/${curveName}/gamut`, hu, gamRaw, wPal, 1000, 8, PALETTE_SIZE);
    // roles must see what CSS will really compute, not MCU's exact cusp
    let gamutCss: number[] | null = null;
    if (gamCss) {
      const f = evalCss(gamCss, ["a", "b"]);
      gamutCss = hu.a.map((_, i) => f(hu.a[i], hu.b[i]));
    }
    palInfo.set(key, {
      key,
      p,
      mode,
      hueCss,
      hu,
      gamutCss,
      gamCss,
      corrCss,
      arcs,
      table,
      absolute,
      wPal,
    });
  }
}

// --- roles -------------------------------------------------------------------
// Roles with the same palette and the same target (light primary and dark inverse
// primary are both tone 40) are one curve. A first pass pools every fit run's
// candidates by the data they describe; the second tunes each pool once, so such
// roles print as the same text and share one registered colour.
const POOL = new Map<string, Set<string>>();
let pooling = true;
let entries: any[] = [];
for (const pass of [0, 1]) {
  pooling = pass === 0;
  entries = [];
  for (const mode of ["light", "dark"] as const) {
    for (const role of ROLES as DynamicColor[]) {
      const roleName = role.name.replaceAll("_", "-");
      const argbs = SCHEMES[mode].map((s) => role.getArgb(s));
      // A role that ignores --m3v-source costs nothing to emit exactly: shadow and scrim
      // are always black, and the 2021 error palette is a fixed hue, so a third of all
      // roles land here. Testing the rendered argb needs no per-variant table.
      if (argbs.every((v) => v === argbs[0])) {
        entries.push({
          role: roleName,
          mode,
          literal: shortHex(argbs[0]),
        });
        continue;
      }
      const p = PALETTES.find(
        (x) => (SCHEMES[mode][0] as any)[x] === role.palette(SCHEMES[mode][0]),
      );
      if (!p) continue;
      const key = `${CSS_KEY[p]}${mode[0]}`;
      const palette = palInfo.get(key);
      if (TONE) {
        if (!pooling) {
          if (!palChroma.has(palette.key)) {
            const Cs = SCHEMES[mode].map((s) => Math.min((s as any)[p].chroma, 120) / 100);
            palChroma.set(palette.key, fitPalette(palette, Cs, 300));
          }
          // dE per unit of T/100 is about 86: OK L runs (T + 16)/116
          const T = fitPalette(
            palette,
            SCHEMES[mode].map((s) => role.getTone(s) / 100),
            860,
          );
          entries.push({ role: roleName, mode, key: palette.key, T });
          // Does this role leave sRGB by more than 1 dE, for any source? If no role does,
          // the sheet needs no --S: the browser's own clip of a colour that close to the
          // edge moves it by less than that (Neutral 2021: at most .6, and no change
          // against MCU), and the sheet saves the edge and a stage per role.
          const fT = evalCss(T, ["a", "b"]),
            fc = evalCss(palChroma.get(palette.key)!, ["a", "b"]);
          palette.hu.a.forEach((a: number, i: number) => {
            const b = palette.hu.b[i];
            if (palette.wPal[i] && overshoot(a, b, fc(a, b), fT(a, b)) > 1) clips = true;
          });
        }
        continue;
      }
      if (!palette.gamutCss) continue; // palette layer not fitted yet; nothing to dump against
      const out = argbs.map((v) => argbToOklch(v));
      const vars = { a: palette.hu.a, b: palette.hu.b, l: palette.gamutCss };
      const meanC = out.reduce((t, o) => t + o[1], 0) / out.length;
      // dE per unit of residual: L and C are oklab channels, so 1000x. A hue offset is
      // in degrees and matters only in proportion to how colourful the role is.
      const L = curve(
        `role/${roleName}/${mode}/lightness`,
        vars,
        out.map((o) => o[0]),
        palette.wPal,
        1000,
        ROLE_TARGET,
        ROLE_SIZE,
      );
      const C = curve(
        `role/${roleName}/${mode}/chroma`,
        vars,
        out.map((o) => o[1]),
        palette.wPal,
        1000,
        ROLE_TARGET,
        ROLE_SIZE,
      );
      const H = curve(
        `role/${roleName}/${mode}/hue`,
        vars,
        out.map((o, i) => circularDiff(o[2], palette.hueCss[i])),
        palette.wPal.map((x: number, i: number) => x * Math.max(out[i][1], 1e-4) ** 2),
        Math.max(meanC, 1e-3) * DEG_TO_RAD * 1000,
        ROLE_TARGET,
        ROLE_SIZE,
      );
      if (L && C && H) entries.push({ role: roleName, mode, key: palette.key, L, C, H });
    }
  }
}

// --- dump mode ---------------------------------------------------------------
if (dumping) {
  // The dump is a couple of MB and fully regenerable, so it goes to build/ (already
  // gitignored) rather than beside the source. Only the fits are worth keeping.
  await mkdir(new URL("../build/", import.meta.url), { recursive: true });
  await writeFile(
    new URL("../build/livetheme-curves.json", import.meta.url),
    JSON.stringify(curves),
  );
  const layers = new Set(curves.map((c) => (c.id.includes("/palette/") ? "palette" : "role")));
  console.log(
    `${variant}: ${curves.length} curves to fit${curves.length ? ` (${[...layers].join(" + ")})` : ""}`,
  );
  if (curves.length === 0) console.log("  nothing left -- run without --dump to emit");
  process.exit(0);
}
if (curves.length) {
  console.error(
    `${variant}: ${curves.length} curves still unfitted; run --dump then livetheme-search.py`,
  );
  process.exit(1);
}

// --- hoisting ----------------------------------------------------------------
// A custom property substitutes as raw tokens, so a var() can carry a FRAGMENT of a
// calc() -- including the channel keywords a/b/l, which resolve where they are USED,
// inside the relative colour. That makes it safe to name any repeated subexpression
// once. Verified byte-identical to the inline form in both engines.
const HOIST: string[] = [];
const hoistable = (s: string) => {
  HOIST.push(s);
  return s;
};
const hoistPass = (decls: string[]) => {
  const seg = [decls.map((x) => `  ${x}`).join(";\n")];
  let i = 0;
  for (const expr of [...new Set(HOIST)].sort((a, b) => b.length - a.length)) {
    let uses = 0;
    for (const s of seg) uses += s.split(expr).length - 1;
    if (uses < 2) continue;
    const name = `--z${i.toString(36)}`,
      ref = `var(${name})`;
    if (name.length + expr.length + 2 + uses * ref.length >= uses * expr.length) continue;
    for (let k = 0; k < seg.length; k++) seg[k] = seg[k].split(expr).join(ref);
    seg.push(`  ${name}: ${expr}`);
    i++;
  }
  return seg.length > 1 ? seg.slice(1).join(";\n") + ";\n" + seg[0] : seg[0];
};

// --- emit --------------------------------------------------------------------
const NUM = /^-?(\d+\.?\d*|\.\d+)$/;
const usesAB = (expr: string) => /\b[ab]\b/.test(expr);
const usedKeys = new Set(entries.filter((e) => !e.literal).map((e) => e.key));
const CE = hoistable("max(hypot(a,b),.00001)");
const pd: string[] = [];
// --u carries: L = source lightness, (a,b) = unit hue vector, alpha = source chroma
pd.push(
  `--u:oklab(from oklab(from var(--m3v-source) l calc(a - ${String(-GREY[0]).slice(1)}) calc(b - ${String(-GREY[1]).slice(1)})) l calc(a/${CE}) calc(b/${CE}) / ${CE})`,
);
// Two palettes can come out identical (2025's error palette is the same in light and
// dark); the second then just points at the first.
const paletteName = new Map<string, string>();
const paletteByExpr = new Map<string, string>();
for (const [key, palette] of palInfo) {
  if (!usedKeys.has(key)) continue;
  let base = "var(--u)";
  // a constant rotation, in degrees, still to be applied
  let turn = 0;
  if (palette.table) {
    // Piecewise-constant in hue, so a sum of steps on h. Only clamp() and arithmetic
    // touch the channel here, which every engine with relative colours accepts.
    // Chromium reports hue in (-180,180] here where Firefox uses [0,360), hence --H:
    // mod() takes the sign of the divisor, so it wraps either into [0,360). It is also
    // scaled by 1000, so each step is a plain difference that rises over 0.001 deg.
    usesH = true;
    const t = palette.table;
    const steps = t.steps.map(
      (st: any) => `${st.delta}*clamp(0,${tidy(`var(--H) - 1000*(${st.thr})`)},1)`,
    );
    const hue = tidy([palette.absolute ? `${t.start}` : `h + ${t.start}`, ...steps].join(" + "));
    // the light and dark palettes share their table, so it is worth a name
    base = hoistable(`oklch(from var(--u) l c calc(${hue}))`);
  } else if (palette.absolute) {
    base = `oklab(from var(--u) l ${n(Math.cos(palette.arcs[0].v * DEG_TO_RAD))} ${n(Math.sin(palette.arcs[0].v * DEG_TO_RAD))})`;
  } else if (Math.abs(palette.arcs[0].v) >= 0.5) turn = palette.arcs[0].v;
  // A correction that tuned down to a constant is just more turn, and exact as one.
  const corrNum = palette.corrCss && NUM.test(palette.corrCss) ? +palette.corrCss : null;
  if (corrNum !== null) turn += corrNum / DEG_TO_RAD;
  if (palette.corrCss && corrNum === null) {
    // The correction rides on the rotation: it was fitted against the PALETTE hue, so
    // it is evaluated on the already-rotated vector. A constant turn of a degree or two
    // folds into its angle instead of costing a stage of its own: the correction then
    // sees (a,b) that far off, far below what it resolves. A first-order rotation also
    // stretches the vector by sqrt(1+T*T), which the series 1 - T*T/2 takes back out.
    const corr = palette.corrCss.replaceAll("sl", "l").replaceAll(/\bc\b/g, "alpha");
    // Only a small turn folds: the rotation is first order, good to a few degrees.
    if (Math.abs(turn) > 3) {
      base = `oklch(from ${base} l c ${channel(`h + ${turn.toFixed(HUE_DIGITS)}`)})`;
      turn = 0;
    }
    const T = hoistable(factor(`${corr} + ${n(turn * DEG_TO_RAD)}`));
    turn = 0;
    const NRM = hoistable(`(1 - .5*${T}*${T})`);
    base = `oklab(from ${base} l calc((a - b*${T})*${NRM}) calc((b + a*${T})*${NRM}))`;
  }
  if (+turn.toFixed(HUE_DIGITS))
    base = `oklch(from ${base} l c ${channel(`h + ${turn.toFixed(HUE_DIGITS)}`)})`;
  // Alpha goes back to 1 here: the roles read only l, a and b, so resetting it once
  // per palette saves doing it in every role.
  // With the tone system no role reads the cusp, and the palette carries its chroma
  // (/1.2, to fit) in alpha, where the shared tone reads it.
  const expr = TONE
    ? `oklab(from ${base} 0 a b / ${alphaOf(palChroma.get(palette.key)!)})`
    : `oklab(from ${base} ${channel(palette.gamCss)} a b / 1)`;
  const same = paletteByExpr.get(expr);
  if (same) {
    paletteName.set(key, same);
    continue;
  }
  paletteByExpr.set(expr, `--h${key}`);
  paletteName.set(key, `--h${key}`);
  pd.push(`--h${key}:${expr}`);
}
const byRole: Record<string, any> = {};
for (const e of entries) (byRole[e.role] ??= {})[e.mode] = e;
const backing: string[] = [];
const backingByExpr = new Map<string, string>();
const aliases = Object.entries(byRole).map(([rn, m]: [string, any]) => {
  const one = (e: any) => {
    if (e.literal) return e.literal;
    if (e.T !== undefined) {
      // the palette at tone T, through the shared tone, then pulled inside the gamut
      const at = `oklab(from var(${paletteName.get(e.key)}) ${channel(e.T)} a b)`;
      if (!clips) return `oklab(from ${at} var(--tone))`;
      return `oklab(from oklab(from ${at} var(--tone)) l calc(a*var(--S)) calc(b*var(--S)))`;
    }
    const from = `var(${paletteName.get(e.key)})`;
    // tuned in radians, see curve()
    const H: string = e.H;
    // No a or b anywhere: the palette colour is a unit vector, so oklch's c is 1 and
    // h is the palette hue, and the role is just its own L, C and a turn.
    if (NUM.test(H) && !usesAB(e.L) && !usesAB(e.C)) {
      const h = +H === 0 ? "h" : channel(`h + ${n(+H / DEG_TO_RAD)}`);
      return `oklch(from ${from} ${channel(e.L)} ${channel(e.C)} ${h})`;
    }
    const C = NUM.test(e.C) ? e.C : hoistable(factor(e.C));
    if (+H === 0) return `oklab(from ${from} ${channel(e.L)} calc(${C}*a) calc(${C}*b))`;
    // small-angle rotation by the fitted hue offset
    const D = factor(H);
    return `oklab(from ${from} ${channel(e.L)} calc(${C}*(a - b*${D})) calc(${C}*(b + a*${D})))`;
  };
  const l = one(m.light),
    d = one(m.dark);
  // Literals have nothing to compute, so only fitted colours get a registered backing.
  const back = (e: any, expr: string) => {
    if (e.literal) return expr;
    // on-on-primary is primary again in some variants; one registered colour will do
    const same = backingByExpr.get(expr);
    if (same) return `var(${same})`;
    // named in order of first use, not by role: a deduped colour serves several roles
    // and modes, and a role-and-mode name would then mislead
    const name = `--r${backing.length.toString(36)}`;
    backingByExpr.set(expr, name);
    backing.push(`${name}:${expr}`);
    return `var(${name})`;
  };
  if (l === d) return `--m3c-${rn}: ${back(m.light, l)}`;
  return `--m3c-${rn}: light-dark(${back(m.light, l)},${back(m.dark, d)})`;
});

// Unregistered, a custom property substitutes as tokens, so every var(--m3c-*) would
// re-expand and re-evaluate kilobytes of maths on every element that uses it. A
// registered <color> is computed once where it is declared and inherited as a colour.
//
// --m3c-* themselves must stay unregistered: a registered light-dark() resolves where
// it is declared, which would break a nested color-scheme. Hence one registered colour
// per mode, with light-dark() choosing between them at the use site.
//
// The registered colours stay out of @layer tokens because token-shaker renames what it
// finds there, which would orphan the @property rules.
// The shared tone and edge: unregistered, so they are text that resolves in whichever
// relative colour uses them. --tone reads l as T/100, alpha as the palette's chroma and
// (a,b) as its hue, and ends with / 1 to put alpha back. min(1, edge) on an
// unnormalized (a,b) is the factor that brings a colour back to the gamut edge, as
// every side d/(p*a + q*b) scales as 1/chroma.
const toneText = (hoist: (s: string) => string) => {
  const sub = (x: string) => x.replaceAll(/\bc\b/g, "(1.2*alpha)");
  const k = hoist(factor(sub(TONE_DATA.K))),
    d = hoist(factor(sub(TONE_DATA.D)));
  return {
    S: channel(`min(1,${TONE_DATA.edge})`),
    tone: `${channel(sub(TONE_DATA.L))} calc(${k}*(a - b*${d})) calc(${k}*(b + a*${d})) / 1`,
  };
};
const toneDecls = () => {
  if (!TONE) return [];
  const t = toneText(hoistable);
  return [...(clips ? [`--S:${t.S}`] : []), `--tone:${t.tone}`];
};
const registered = [...pd, ...backing].map((x) => x.slice(0, x.indexOf(":")));
const css = `${registered
  .map((x) => `@property ${x}{syntax:"<color>";inherits:true;initial-value:#000}`)
  .join("\n")}
:root {
  color-scheme: light dark;
}
@layer tokens {
  :root {
    --m3v-source: AccentColor;
  }
  :root, .m3-theme {
    ${aliases.join(";\n    ")};
  }
}
:root, .m3-theme {
${usesH ? "  --H:(1000*mod(h,360));\n" : ""}${hoistPass([...toneDecls(), ...pd, ...backing])}
}
`;
// Alongside the library's other stylesheets, so svelte-package ships it and it is
// imported the same way they are. scripts/generate-tailwind.ts writes into the same
// directory for the same reason.
const out = new URL(`../src/lib/etc/livetheme/${variant}.css`, import.meta.url);
await mkdir(new URL("../src/lib/etc/livetheme/", import.meta.url), { recursive: true });
await writeFile(out, css);
console.log(
  `${variant}: ${ROLES.length} roles -> src/lib/etc/livetheme/${variant}.css` +
    `  ${(css.length / 1024).toFixed(1)} KB raw, ${gzipSync(css).length} B gzip`,
);

// --- custom colours -----------------------------------------------------------
// Material's customColor, from any colour, through the same shared tone. Independent of
// the variant, so one file serves every theme. Usage:
// <div class="m3-custom" style="--m3v-custom: orange">
{
  const t = toneText((x) => x);
  // the colour as the themes see it: HCT's grey offset, and opaque, as color-mix would
  // otherwise premultiply the hue riding in l
  const [gx, gy] = GREY.map((g) => String(-g).slice(1));
  // The custom colour's own hue goes in l, as atan2 straight off the colour: Chromium
  // reads h as 0 in l when the origin is itself a relative colour.
  const own = `oklab(from var(--m3v-custom) calc(mod(atan2(b - ${gy},a - ${gx}),360deg)/360deg) calc(a - ${gx}) calc(b - ${gy}) / 1)`;
  const grey = (v: string) =>
    `oklab(from var(${v}) l calc(a - ${String(-GREY[0]).slice(1)}) calc(b - ${String(-GREY[1]).slice(1)}) / 1)`;
  const role = (T: number) =>
    `oklab(from oklab(from oklab(from var(--m3x-k) ${n(T / 100)} a b) var(--m3x-tone)) l calc(a*var(--m3x-s)) calc(b*var(--m3x-s)))`;
  const reg = ["--m3x-k"];
  const decl: string[] = [];
  const ref = (T: number) => {
    if (T === 100) return "#fff";
    const name = `--m3x-${T}`;
    if (!reg.includes(name)) {
      reg.push(name);
      decl.push(`${name}: ${role(T)}`);
    }
    return `var(${name})`;
  };
  // [role, light tone, dark tone], as customColor
  const roles: [string, number, number][] = [
    ["custom", 40, 80],
    ["on-custom", 100, 20],
    ["custom-container", 90, 30],
    ["on-custom-container", 10, 90],
  ];
  const aliases = roles.map(([r, l, d]) => `--m3c-${r}: light-dark(${ref(l)},${ref(d)})`);
  const custom = `/* Custom colours, as Material's customColor: <div class="m3-custom" style="--m3v-custom: orange">
   gives --m3c-custom, --m3c-on-custom, --m3c-custom-container and --m3c-on-custom-container.
   The colour's hue, harmonized toward --m3v-source by up to 15deg (--m3v-custom-harmonize: 0
   turns that off), at chroma 48 or the colour's own if more. Use it inside a live theme, or
   set --m3v-source here too. */
${reg.map((x) => `@property ${x}{syntax:"<color>";inherits:true;initial-value:#000}`).join("\n")}
.m3-custom {
  /* The palette: hue as a unit vector, chroma/120 in alpha. Harmonizing needs both hues
     at once, which no relative colour can read, so they are mixed: a 50% oklch mix lands
     on the half-way hue, while the colour's own hue rides along in l (h/360, halved by
     the mix) and its chroma in c (the source's is fixed at .05, so its hue is never
     powerless). */
  --m3x-k: oklch(from color-mix(in oklch,${own},oklch(from ${grey("--m3v-source")} 0 .05 h / 1)) 0 1 calc(l*720 + clamp(-15*var(--m3v-custom-harmonize,1),mod(h - l*720 + 180,360) - 180,15*var(--m3v-custom-harmonize,1))) / max(.4,6*c - .15));
  --m3x-s: ${t.S};
  --m3x-tone: ${t.tone};
  ${[...decl, ...aliases].join(";\n  ")};
}
`;
  await writeFile(new URL("../src/lib/etc/livetheme/custom.css", import.meta.url), custom);
}
