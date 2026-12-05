/**
 * Fits scripts/livetheme-tone.json: MCU's palette.tone(T) as CSS, shared by every role
 * of the 2021 live themes and by custom colours. Slow (tens of minutes); rerun only when
 * MCU's tonal palettes change. `node scripts/fit-livetheme-tone.ts`
 *
 * Two parts, both in OK:
 *
 * edge: the sRGB gamut at lightness l, as min over the RGB faces of d(l)/(p*a + q*b).
 *   Seeded from where MCU's chroma-200 palettes sit on each face (the channel that
 *   clips names the face), then tuned. Every side scales as 1/chroma, so on an
 *   unnormalized colour min(1, edge) is the factor that brings it back to the edge.
 *
 * L, K, D: the colour at tone T of a palette with unit key hue (a,b) and chroma
 *   c = C/100, with l = T/100: lightness, chroma before the gamut, and a hue turn.
 *   K is tuned through the edge, as min(K, edge), so it is never asked to fit where
 *   MCU itself is up against the gamut.
 */
import { TonalPalette } from "@ktibow/material-color-utilities-nightly";
import { writeFileSync } from "node:fs";
import { tune, compile } from "./livetheme-tune.ts";

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const ok = (argb: number) => {
  const R = lin(((argb >> 16) & 255) / 255),
    G = lin(((argb >> 8) & 255) / 255),
    B = lin((argb & 255) / 255);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B),
    m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B),
    s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};
const solve = (A: number[][], y: number[]) => {
  const n = A[0].length;
  const M = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n + 1 }, (_, j) =>
      j < n ? A.reduce((s, r) => s + r[i] * r[j], 0) : A.reduce((s, r, q) => s + r[i] * y[q], 0),
    ),
  );
  for (let c = 0; c < n; c++)
    for (let r = 0; r < n; r++)
      if (r !== c) {
        const f = M[r][c] / M[c][c];
        for (let q = c; q <= n; q++) M[r][q] -= f * M[c][q];
      }
  return M.map((r, i) => r[n] / r[i]);
};
const f4 = (x: number) => x.toFixed(4);

// --- edge ----------------------------------------------------------------------
type P = { x: number; y: number; l: number };
const ea: number[] = [],
  eb: number[] = [],
  el: number[] = [],
  ey: number[] = [];
const faces: Record<string, P[]> = {};
for (let T = 10; T <= 95; T += 2.5)
  for (let h = 0; h < 360; h += 3) {
    const argb = TonalPalette.fromHueAndChroma(h, 200).tone(T);
    const o = ok(argb),
      c = Math.hypot(o[1], o[2]);
    ea.push(o[1] / c);
    eb.push(o[2] / c);
    el.push(o[0]);
    ey.push(c);
    [(argb >> 16) & 255, (argb >> 8) & 255, argb & 255].forEach((v, i) => {
      if (v <= 1 || v >= 254)
        (faces[`${"rgb"[i]}${v <= 1 ? 0 : 1}`] ??= []).push({ x: o[1], y: o[2], l: o[0] });
    });
  }
const sides: string[] = [];
for (const pts of Object.values(faces)) {
  if (pts.length < 10) continue;
  // The face's line in (a,b) turns with l: fit one per band of l, then the normal
  // (p, q) as linear in l, then the distance d as quadratic in l against that normal.
  const bands: number[][] = [];
  for (const B of new Set(pts.map((p) => Math.round(p.l * 10)))) {
    const q = pts.filter((p) => Math.round(p.l * 10) === B);
    if (q.length < 6) continue;
    const ax = q.reduce((s, p) => s + p.x, 0) / q.length,
      ay = q.reduce((s, p) => s + p.y, 0) / q.length;
    let xx = 0,
      xy = 0,
      yy = 0;
    for (const p of q) {
      xx += (p.x - ax) ** 2;
      xy += (p.x - ax) * (p.y - ay);
      yy += (p.y - ay) ** 2;
    }
    const th = 0.5 * Math.atan2(2 * xy, xx - yy);
    let P = -Math.sin(th),
      Q = Math.cos(th);
    if (P * ax + Q * ay < 0) ((P = -P), (Q = -Q));
    bands.push([B / 10, P, Q]);
  }
  const mx = pts.reduce((s, p) => s + p.x, 0),
    my = pts.reduce((s, p) => s + p.y, 0);
  const linear = (k: number) => {
    if (bands.length < 2) return [k === 1 ? mx / Math.hypot(mx, my) : my / Math.hypot(mx, my), 0];
    const [c0, c1] = solve(
      bands.map((r) => [1, r[0]]),
      bands.map((r) => r[k]),
    );
    return [c0, c1];
  };
  const [p0, p1] = linear(1),
    [q0, q1] = linear(2);
  const ds = pts.map((p) => (p0 + p1 * p.l) * p.x + (q0 + q1 * p.l) * p.y);
  const [d0, d1, d2] = solve(
    pts.map((p) => [1, p.l, p.l * p.l]),
    ds,
  );
  sides.push(
    `max(${f4(d0)} + ${f4(d1)}*l + ${f4(d2)}*l*l,.0001)/max((${f4(p0)} + ${f4(p1)}*l)*a + (${f4(q0)} + ${f4(q1)}*l)*b,.001)`,
  );
}
const E = tune(
  [`min(${sides.join(",")})`],
  { vars: { a: ea, b: eb, l: el }, y: ey, w: ey.map(() => 1), scale: 1000 },
  60,
)!;
console.log(`edge: rmse ${E.rmse.toFixed(1)}, worst ${E.worst.toFixed(0)}, ${E.bytes} B`);

// --- the tone ------------------------------------------------------------------
const A: number[] = [],
  B: number[] = [],
  c: number[] = [],
  t: number[] = [],
  L: number[] = [],
  K: number[] = [],
  D: number[] = [],
  wd: number[] = [];
for (const C of [2, 4, 6, 8, 12, 16, 24, 36, 48, 64, 90, 120])
  for (let T = 5; T <= 98; T += 3)
    for (let h = 0; h < 360; h += 6) {
      const pal = TonalPalette.fromHueAndChroma(h, C);
      const k = ok(pal.keyColor.toInt()),
        th = Math.atan2(k[2], k[1]);
      const o = ok(pal.tone(T));
      A.push(Math.cos(th));
      B.push(Math.sin(th));
      c.push(C / 100);
      t.push(T / 100);
      L.push(o[0]);
      K.push(Math.hypot(o[1], o[2]));
      // CSS turns (a,b) to (a - b*D, b + a*D): a turn of atan(D), so D is fitted as tan
      const d = Math.atan2(o[2], o[1]) - th;
      D.push(Math.tan(Math.atan2(Math.sin(d), Math.cos(d))));
      // a hue error matters in proportion to how colourful the colour is
      wd.push(K.at(-1)! ** 2);
    }
const V = { a: A, b: B, c, l: t };
// One formula serves every role, so it is worth far more bytes than any one role's.
const LAMBDA = 400;
const HUE = ["", "a", "b", "a*b", "a*a", "a*a*b", "a*a*a"];
const basis = (pows: string[], k0: string) =>
  pows
    .flatMap((p) => HUE.map((m) => [m, p].filter(Boolean).join("*") || "1"))
    .map((x, i) => (i === 0 ? `${k0}*${x}` : `.01*${x}`))
    .join(" + ");
// For grey, OK L is exactly (T + 16)/116; the rest corrects for hue, chroma and tone.
const Lf = tune(
  [`.862*l + .138 + ${basis(["c", "c*l", "c*l*l", "c*c"], ".01")}`],
  { vars: V, y: L, w: L.map(() => 1), scale: 1000 },
  LAMBDA,
)!;
const Df = tune(
  [basis(["", "l", "c", "c*l"], ".01"), "0"],
  { vars: V, y: D, w: wd, scale: 100 },
  LAMBDA,
  (s) => (s === "0" ? 0 : 24),
)!;
// The edge at the lightness and hue CSS will really have
const fL = compile(Lf.css, ["a", "b", "c", "l"]),
  fD = compile(Df.css, ["a", "b", "c", "l"]),
  fE = compile(E.css, ["l", "a", "b"]);
// That turn also stretches (a,b) by sqrt(1 + D*D), so K is fitted against chroma over
// the stretch, and the edge it must stay under is divided by it too.
const stretch = A.map((_, i) => Math.hypot(1, fD(1, [[A[i]], [B[i]], [c[i]], [t[i]]])[0]));
const e = A.map((_, i) => {
  const col = [[A[i]], [B[i]], [c[i]], [t[i]]];
  const th = Math.atan2(B[i], A[i]) + Math.atan(fD(1, col)[0]);
  return fE(1, [[fL(1, col)[0]], [Math.cos(th)], [Math.sin(th)]])[0] / stretch[i];
});
const Kt = K.map((k, i) => k / stretch[i]);
// Below the edge, OK chroma is c times a gentle shape in tone and hue.
const Kf = tune(
  [`min(c*(${basis(["", "l", "c", "l*l"], ".25")}),e)`],
  { vars: { ...V, e }, y: Kt, w: K.map(() => 1), scale: 1000 },
  LAMBDA,
)!;
const k = Kf.css.match(/^min\((.*),e\)$/)?.[1] ?? Kf.css.match(/^min\(e,(.*)\)$/)?.[1];
if (!k) throw new Error(`can't separate the edge from ${Kf.css}`);
console.log(
  `tone: L rmse ${Lf.rmse.toFixed(1)}, K ${Kf.rmse.toFixed(1)}, D ${Df.rmse.toFixed(1)}; ${Lf.bytes + Kf.bytes + Df.bytes} B`,
);
writeFileSync(
  new URL("./livetheme-tone.json", import.meta.url),
  JSON.stringify({ L: Lf.css, K: k, D: Df.css, edge: E.css }, null, 2) + "\n",
);
