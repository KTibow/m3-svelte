/**
 * Trade bytes against accuracy for one fitted curve, the same way for every curve.
 *
 * The search (livetheme-search.py) hands over expressions whose numbers were good for
 * the expression it found, at the precision it happened to print. Here each candidate
 * is treated as a shape with free constants: the constants are re-optimised against
 * the data this curve will really see, then digits and whole terms are given up one
 * at a time for as long as that lowers
 *
 *     cost = bytes + LAMBDA * error
 *
 * One LAMBDA for every curve means every curve stops at the same price per unit of
 * accuracy, so no byte is spent on one curve that would buy more accuracy on another.
 * A fixed tolerance per curve can't do that: it lets a curve that is cheap to make
 * exact stay sloppy, and makes an expensive one pay for precision nobody sees.
 *
 * Several candidates can come in for one curve (fits searched at different targets);
 * whichever is cheapest after tuning wins.
 */

import { CSS_FNS, factorOut, normalize, parse, print, toJs, type Node } from "./livetheme-expr.ts";

type Term = { s: 1 | -1; e: Node; nums: Node[]; coef: Node | null };

const numsOf = (e: Node, out: Node[] = []): Node[] => {
  if (e.k === "num") out.push(e);
  else if (e.k === "call") e.args.forEach((a) => numsOf(a, out));
  else if (e.k === "sum") e.terms.forEach((t) => numsOf(t.e, out));
  else if (e.k === "prod") e.fs.forEach((f) => numsOf(f.e, out));
  return out;
};

/** a candidate, normalized, as top-level terms whose numbers are the parameters */
const split = (css: string) => {
  const root = normalize(parse(css));
  const terms: Term[] = (root.k === "sum" ? root.terms : [{ s: 1 as const, e: root }]).map((t) => {
    const coef =
      t.e.k === "num" ? t.e : t.e.k === "prod" && t.e.fs[0].e.k === "num" ? t.e.fs[0].e : null;
    return { s: t.s, e: t.e, nums: numsOf(t.e), coef };
  });
  const params = terms.flatMap((t) => t.nums);
  return { terms, params };
};

export type Data = {
  vars: Record<string, number[]>;
  y: number[];
  w: number[];
  scale: number;
};

export const compile = (expr: string, names: string[]) => {
  // CSS text in, JS out; a bare string is already JS
  if (!expr.includes("P[")) expr = toJs(parse(expr));
  const fns = Object.keys(CSS_FNS);
  const body = `const out = new Float64Array(n);
for (let i = 0; i < n; i++) { ${names.map((k, j) => `const ${k} = V${j}[i];`).join(" ")} out[i] = ${expr}; }
return out;`;
  const f = new Function(...fns, "n", ...names.map((_, j) => `V${j}`), "P", body);
  const impls = fns.map((k) => CSS_FNS[k]);
  return (n: number, cols: ArrayLike<number>[], P: ArrayLike<number> = []) =>
    f(...impls, n, ...cols, P) as Float64Array;
};

export const measure = (p: ArrayLike<number>, d: Data, wSum: number, meanW: number) => {
  let sq = 0,
    worst = 0;
  for (let i = 0; i < d.y.length; i++) {
    const e = p[i] - d.y[i];
    if (!Number.isFinite(e)) return { rmse: Infinity, worst: Infinity, err: Infinity };
    sq += d.w[i] * e * e;
    if (d.w[i]) worst = Math.max(worst, Math.abs(e) * Math.sqrt(d.w[i] / meanW));
  }
  const rmse = Math.sqrt(sq / wSum) * d.scale;
  worst *= d.scale;
  // mostly the typical error, with enough of the worst case to keep outliers in check
  return { rmse, worst, err: rmse + 0.15 * worst };
};

/** plain Nelder-Mead over the entries of `x` named in `free` */
const nelderMead = (f: (x: number[]) => number, x0: number[], free: number[], iters: number) => {
  if (!free.length) return x0;
  const k = free.length;
  const at = (v: number[]) => {
    const x = [...x0];
    free.forEach((j, i) => (x[j] = v[i]));
    return x;
  };
  const start = free.map((j) => x0[j]);
  let simplex = [start];
  for (let i = 0; i < k; i++) {
    const v = [...start];
    v[i] = v[i] !== 0 ? v[i] * 1.08 : 0.01;
    simplex.push(v);
  }
  let vals = simplex.map((v) => f(at(v)));
  for (let it = 0; it < iters; it++) {
    const order = vals.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]);
    simplex = order.map((o) => simplex[o[1]]);
    vals = order.map((o) => o[0]);
    const c = new Array(k).fill(0);
    for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) c[j] += simplex[i][j] / k;
    const pt = (t: number) => c.map((cj, j) => cj + t * (simplex[k][j] - cj));
    const r = pt(-1),
      fr = f(at(r));
    if (fr < vals[0]) {
      const e = pt(-2),
        fe = f(at(e));
      if (fe < fr) ((simplex[k] = e), (vals[k] = fe));
      else ((simplex[k] = r), (vals[k] = fr));
    } else if (fr < vals[k - 1]) ((simplex[k] = r), (vals[k] = fr));
    else {
      const q = pt(fr < vals[k] ? -0.5 : 0.5),
        fq = f(at(q));
      if (fq < Math.min(fr, vals[k])) ((simplex[k] = q), (vals[k] = fq));
      else
        for (let i = 1; i <= k; i++) {
          simplex[i] = simplex[i].map((v, j) => simplex[0][j] + 0.5 * (v - simplex[0][j]));
          vals[i] = f(at(simplex[i]));
        }
    }
    if (Math.abs(vals[k] - vals[0]) < 1e-12 * (1 + Math.abs(vals[0]))) break;
  }
  const best = vals.indexOf(Math.min(...vals));
  return at(simplex[best]);
};

// How many move sequences the search keeps alive. Restarting Nelder-Mead from
// scrambled constants was tried too and never found a lower valley; this does
// find shorter forms (about 1% of the stylesheet).
const BEAM = 3;

export type Tuned = { css: string; rmse: number; worst: number; err: number; bytes: number };

/**
 * The cheapest form of the cheapest candidate. `overhead(css)` is what the curve costs
 * the stylesheet beyond its own text: a hue offset of zero, say, drops a rotation.
 */
export const tune = (
  candidates: string[],
  d: Data,
  lambda: number,
  overhead: (css: string) => number = () => 0,
): Tuned | null => {
  const names = Object.keys(d.vars);
  const cols = names.map((k) => Float64Array.from(d.vars[k]));
  const n = d.y.length;
  const wSum = d.w.reduce((t, x) => t + x, 0);
  if (!wSum) return null;
  const meanW = wSum / d.w.length;
  const score = (css: string) => {
    let p: Float64Array;
    try {
      p = compile(css, names)(n, cols);
    } catch {
      return null;
    }
    const m = measure(p, d, wSum, meanW);
    const bytes = css.length + overhead(css);
    return { css, ...m, bytes, cost: bytes + lambda * m.err };
  };

  let best: ReturnType<typeof score> = null;
  for (const cand of new Set(candidates)) {
    let parsed: ReturnType<typeof split>;
    try {
      parsed = split(cand);
    } catch {
      continue;
    }
    const { terms, params } = parsed;
    const values = params.map((p) => (p as { v: number }).v);
    const index = new Map(params.map((p, j) => [p, j]));
    const live = terms.map(() => true);
    // each term as a function of the parameter vector P
    const fns = terms.map((t) => {
      try {
        return compile(
          toJs(t.e, (node) => `P[${index.get(node)}]`),
          names,
        );
      } catch {
        return null;
      }
    });
    if (fns.some((f) => !f)) continue;
    const coefOf = (t: Term) => (t.coef ? index.get(t.coef)! : null);
    const termsWith = (j: number) => terms.filter((t) => t.nums.includes(params[j]));
    /** the candidate's text with the numbers in `vals`, normalized */
    const printWith = (vals: number[], alive: boolean[]) => {
      const saved = params.map((p) => (p as { v: number }).v);
      params.forEach((p, j) => ((p as { v: number }).v = vals[j]));
      const kept = terms.filter((_, i) => alive[i]).map((t) => ({ s: t.s, e: t.e }));
      const text = kept.length ? print(factorOut(normalize({ k: "sum", terms: kept }))) : "0";
      params.forEach((p, j) => ((p as { v: number }).v = saved[j]));
      return text;
    };
    const predict = (P: number[], alive = live) => {
      const out = new Float64Array(n);
      terms.forEach((t, i) => {
        if (!alive[i]) return;
        const v = fns[i]!(n, cols, P);
        for (let s = 0; s < n; s++) out[s] += t.s * v[s];
      });
      return out;
    };
    const err = (P: number[], alive = live) => measure(predict(P, alive), d, wSum, meanW).err;
    // digits[j] undefined = free, else frozen at that many decimals
    const digits: (number | undefined)[] = values.map(() => undefined);
    const freeIdx = () => values.map((_, j) => j).filter((j) => digits[j] === undefined);

    /** least squares on the free multipliers of live terms, others held */
    const linearRefit = (P: number[], alive: boolean[]) => {
      const lin = terms
        .map((t, i) => ({ t, i }))
        .filter(({ t, i }) => alive[i] && coefOf(t) !== null && digits[coefOf(t)!] === undefined);
      if (!lin.length) return P;
      const Q = [...P];
      for (const { t } of lin) Q[coefOf(t)!] = 1;
      const basis = lin.map(({ t, i }) => {
        const v = fns[i]!(n, cols, Q);
        return v.map((x) => x * t.s);
      });
      const rest = predict(
        Q,
        alive.map((a, i) => a && !lin.some((l) => l.i === i)),
      );
      const r = d.y.map((y, s) => y - rest[s]);
      const k = lin.length;
      const A = basis.map((p) =>
        basis.map((q) => {
          let t = 0;
          for (let s = 0; s < n; s++) t += d.w[s] * p[s] * q[s];
          return t;
        }),
      );
      const bv = basis.map((p) => {
        let t = 0;
        for (let s = 0; s < n; s++) t += d.w[s] * p[s] * r[s];
        return t;
      });
      for (let i = 0; i < k; i++) A[i][i] += 1e-12;
      const x = solve(A, bv);
      if (!x || x.some((v) => !Number.isFinite(v))) return P;
      lin.forEach(({ t }, i) => (Q[coefOf(t)!] = x[i]));
      return err(Q, alive) <= err(P, alive) ? Q : P;
    };
    const refine = (P: number[], alive: boolean[], iters: number) => {
      let Q = linearRefit(P, alive);
      // only the constants of live terms are worth moving
      const free = freeIdx().filter((j) => termsWith(j).some((t) => alive[terms.indexOf(t)]));
      if (free.length) Q = nelderMead((x) => err(x, alive), Q, free, iters);
      return linearRefit(Q, alive);
    };
    const rounded = (P: number[]) => P.map((v, j) => +v.toFixed(digits[j] ?? 6));
    // Error through the compiled terms, bytes through the printer: printing normalizes,
    // which never changes the value, so recompiling every trial would buy nothing.
    const costOf = (P: number[], alive: boolean[]) => {
      const R = rounded(P);
      const css = printWith(R, alive);
      const m = measure(predict(R, alive), d, wSum, meanW);
      if (!Number.isFinite(m.err)) return null;
      const bytes = css.length + overhead(css);
      return { css, ...m, bytes, cost: bytes + lambda * m.err };
    };

    let P = refine(values, live, 400);
    // the search's own numbers are a candidate too, in case refining made it worse
    if (err(values) < err(P)) P = values;
    type State = {
      P: number[];
      live: boolean[];
      digits: (number | undefined)[];
      c: NonNullable<ReturnType<typeof costOf>>;
    };
    const load = (st: State) => {
      live.splice(0, live.length, ...st.live);
      digits.splice(0, digits.length, ...st.digits);
    };
    const start = costOf(P, live);
    if (!start) continue;
    let beam: State[] = [{ P, live: [...live], digits: [...digits], c: start }];
    let top = beam[0];
    // Beam search over moves: the greedy walk takes the single best move and stops at
    // the first one that doesn't pay; a beam keeps the runners-up and lets the walk go
    // a step or two downhill-in-cost-but-not-yet, which is how it gets out of a dip.
    for (let stall = 0; stall <= (BEAM > 1 ? 2 : 0);) {
      const kids: State[] = [];
      for (const st of beam) {
        load(st);
        if (st.live.filter(Boolean).length > 1)
          terms.forEach((_, i) => {
            if (!st.live[i]) return;
            const alive = st.live.map((a, k) => a && k !== i);
            const Q = linearRefit(st.P, alive);
            const c = costOf(Q, alive);
            if (c) kids.push({ P: Q, live: alive, digits: [...st.digits], c });
          });
        for (const j of freeIdx().filter((j) =>
          termsWith(j).some((t) => st.live[terms.indexOf(t)]),
        ))
          for (let dg = 0; dg <= 4; dg++) {
            const Q = [...st.P];
            Q[j] = +st.P[j].toFixed(dg);
            digits[j] = dg;
            const R = linearRefit(Q, live);
            const c = costOf(R, live);
            const dgs = [...digits];
            digits[j] = undefined;
            if (c) kids.push({ P: R, live: [...live], digits: dgs, c });
          }
      }
      const seen = new Set<string>();
      const ranked = kids
        .sort((x, y) => x.c.cost - y.c.cost)
        .filter((k) => !seen.has(k.c.css + k.digits.join()) && seen.add(k.c.css + k.digits.join()))
        .slice(0, BEAM);
      if (!ranked.length) break;
      beam = ranked.map((k) => {
        load(k);
        const R = refine(k.P, live, 60);
        return { ...k, P: R, c: costOf(R, live) ?? k.c };
      });
      beam.sort((x, y) => x.c.cost - y.c.cost);
      if (beam[0].c.cost < top.c.cost - 1e-9) ((top = beam[0]), (stall = 0));
      else stall++;
    }
    const cur = top.c;
    if (cur && (!best || cur.cost < best.cost)) best = cur;
  }
  if (!best) return null;
  // the one check on the printed text itself
  const check = score(best.css);
  if (!check || Math.abs(check.err - best.err) > 1e-6 * (1 + best.err))
    throw new Error(`printing changed ${best.css}: ${check?.err} vs ${best.err}`);
  return { css: best.css, rmse: best.rmse, worst: best.worst, err: best.err, bytes: best.bytes };
};

const solve = (m: number[][], v: number[]) => {
  const n = v.length;
  const a = m.map((row, i) => [...row, v[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    [a[c], a[p]] = [a[p], a[c]];
    if (Math.abs(a[c][c]) < 1e-14) return null;
    for (let r = c + 1; r < n; r++) {
      const f = a[r][c] / a[c][c];
      for (let k = c; k <= n; k++) a[r][k] -= f * a[c][k];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let c = n - 1; c >= 0; c--) {
    let t = a[c][n];
    for (let k = c + 1; k < n; k++) t -= a[c][k] * x[k];
    x[c] = t / a[c][c];
  }
  return x;
};
