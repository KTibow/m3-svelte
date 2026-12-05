/**
 * CSS math expressions as trees, so they are simplified and printed in one place.
 *
 * Fitted curves arrive as text from a symbolic search, and the stylesheet is built by
 * composing them (a chroma times a rotation, a correction plus a turn). Gluing text
 * produces things like `.99*a - -.02*b`, `calc(.72)`, `(.01)*x` or
 * `max(min(.94,min(.9 - a,b)),.93)`. Rather than patch each pattern, every expression
 * goes through parse -> normalize -> print:
 *
 *  - constants are folded, and a product carries one numeric coefficient, in front
 *  - signs live on sum terms, never as a negative coefficient after " - "
 *  - nested min/max flatten, constant arguments merge, max(min(x,hi),lo) is clamp()
 *  - parentheses only where precedence needs them, calc() only where a channel needs it
 *
 * Normalizing never changes the value (up to float rounding), so it is safe on fitted
 * expressions: the curve the tuner measured is the curve that ships.
 */

export type Node =
  | { k: "num"; v: number }
  | { k: "id"; n: string } // channel keyword, or an opaque var(--x)
  | { k: "call"; f: string; args: Node[] }
  | { k: "sum"; terms: { s: 1 | -1; e: Node }[] }
  | { k: "prod"; fs: { e: Node; div: boolean }[] };

// --- parsing -----------------------------------------------------------------
const TOKEN =
  /\s*(var\(--[\w-]+\)|\d+\.?\d*(?:e-?\d+)?|\.\d+(?:e-?\d+)?|[a-zA-Z_][\w-]*\(?|[-+*/(),])/y;

export const parse = (src: string): Node => {
  const toks: string[] = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < src.length) {
    if (/^\s*$/.test(src.slice(TOKEN.lastIndex))) break;
    const at = TOKEN.lastIndex;
    const m = TOKEN.exec(src);
    if (!m) throw new Error(`cannot parse ${JSON.stringify(src)} at ${at}`);
    toks.push(m[1]);
  }
  let i = 0;
  const peek = () => toks[i];
  const take = (t?: string) => {
    if (t !== undefined && toks[i] !== t) throw new Error(`expected ${t} in ${src}`);
    return toks[i++];
  };
  const sum = (): Node => {
    const terms: { s: 1 | -1; e: Node }[] = [{ s: 1, e: prod() }];
    while (peek() === "+" || peek() === "-") terms.push({ s: take() === "-" ? -1 : 1, e: prod() });
    return terms.length === 1 ? terms[0].e : { k: "sum", terms };
  };
  const prod = (): Node => {
    const fs = [{ e: unary(), div: false }];
    while (peek() === "*" || peek() === "/") fs.push({ div: take() === "/", e: unary() });
    return fs.length === 1 ? fs[0].e : { k: "prod", fs };
  };
  const unary = (): Node => {
    if (peek() === "-") {
      take();
      return {
        k: "prod",
        fs: [
          { e: { k: "num", v: -1 }, div: false },
          { e: unary(), div: false },
        ],
      };
    }
    if (peek() === "+") take();
    return atom();
  };
  const atom = (): Node => {
    const t = take();
    if (t === "(") {
      const e = sum();
      take(")");
      return e;
    }
    if (/^[\d.]/.test(t)) return { k: "num", v: +t };
    if (t.endsWith("(")) {
      const args = [sum()];
      while (peek() === ",") (take(), args.push(sum()));
      take(")");
      return { k: "call", f: t.slice(0, -1), args };
    }
    return { k: "id", n: t };
  };
  const e = sum();
  if (i !== toks.length) throw new Error(`trailing input in ${src}`);
  return e;
};

// --- normalizing ---------------------------------------------------------------
const num = (v: number): Node => ({ k: "num", v });
const isNum = (e: Node): e is { k: "num"; v: number } => e.k === "num";
const FOLD: Record<string, (...x: number[]) => number> = {
  min: Math.min,
  max: Math.max,
  abs: Math.abs,
  sign: Math.sign,
  hypot: Math.hypot,
  cos: Math.cos,
  sin: Math.sin,
  round: (x, step = 1) => Math.round(x / step) * step,
  clamp: (lo, v, hi) => Math.max(lo, Math.min(v, hi)),
};

/** split a normalized node into coefficient * rest (rest null if it is a number) */
const coef = (e: Node): [number, Node | null] => {
  if (isNum(e)) return [e.v, null];
  if (e.k === "prod" && isNum(e.fs[0].e) && !e.fs[0].div) {
    const rest = e.fs.slice(1);
    return [e.fs[0].e.v, rest.length === 1 && !rest[0].div ? rest[0].e : { k: "prod", fs: rest }];
  }
  return [1, e];
};
const scaled = (c: number, rest: Node | null): Node => {
  if (!rest || c === 0) return num(rest ? 0 : c);
  if (c === 1) return rest;
  const fs = rest.k === "prod" ? rest.fs : [{ e: rest, div: false }];
  return { k: "prod", fs: [{ e: num(c), div: false }, ...fs] };
};
const key = (e: Node) => print(e);
/** a canonical order: plain names, then compound terms, then numbers; by text */
const order = (p: Node, q: Node) => {
  const rank = (e: Node) => (e.k === "id" ? 0 : e.k === "num" ? 2 : 1);
  const kp = print(coef(p)[1] ?? p),
    kq = print(coef(q)[1] ?? q);
  return rank(coef(p)[1] ?? p) - rank(coef(q)[1] ?? q) || (kp < kq ? -1 : kp > kq ? 1 : 0);
};

const sumOf = (parts: { s: 1 | -1; e: Node }[], spread: boolean): Node => {
  let c = 0;
  const terms: { s: 1 | -1; e: Node }[] = [];
  const add = (s: number, x: Node) => {
    if (x.k === "sum") return x.terms.forEach((t) => add(s * t.s, t.e));
    const [k, rest] = coef(x);
    if (spread && rest?.k === "sum" && k !== 1)
      return rest.terms.forEach((t) => add(s * k * t.s, t.e));
    if (!rest) return void (c += s * k);
    const v = s * k;
    // like terms merge: .02*a + .03*a is .05*a
    const same = terms.find((t) => key(coef(t.e)[1]!) === key(rest));
    if (same) {
      const total = same.s * coef(same.e)[0] + v;
      same.s = total < 0 ? -1 : 1;
      same.e = scaled(Math.abs(total), rest);
      return;
    }
    terms.push({ s: v < 0 ? -1 : 1, e: scaled(Math.abs(v), rest) });
  };
  for (const t of parts) add(t.s, t.e);
  // a fixed order, for the same reason as in products
  const live = terms.filter((t) => !(isNum(t.e) && t.e.v === 0)).sort((p, q) => order(p.e, q.e));
  if (c !== 0) live.push({ s: c < 0 ? -1 : 1, e: num(Math.abs(c)) });
  if (!live.length) return num(0);
  // a positive term first, so the sum doesn't open with a unary minus
  const first = live.findIndex((t) => t.s > 0);
  if (first > 0) live.unshift(...live.splice(first, 1));
  if (live.length === 1)
    return live[0].s > 0 ? live[0].e : scaled(-coef(live[0].e)[0], coef(live[0].e)[1]);
  return { k: "sum", terms: live };
};

export const normalize = (e: Node): Node => {
  switch (e.k) {
    case "num":
    case "id":
      return e;
    case "prod": {
      let c = 1;
      const fs: { e: Node; div: boolean }[] = [];
      for (const f of e.fs) {
        const x = normalize(f.e);
        const [k, rest] = coef(x);
        c = f.div ? c / k : c * k;
        if (!rest) continue;
        // a sum with no positive term reads better negated, its sign in the coefficient
        if (rest.k === "sum" && rest.terms.every((t) => t.s < 0)) {
          c = -c;
          fs.push({
            e: { k: "sum", terms: rest.terms.map((t) => ({ s: 1, e: t.e })) },
            div: f.div,
          });
          continue;
        }
        if (rest.k === "prod" && !f.div) fs.push(...rest.fs);
        else fs.push({ e: rest, div: f.div });
      }
      if (c === 0) return num(0);
      // a divisor can't lead, so the multiplied factors go first
      // ...and within each group a fixed order, so a*l and l*a print alike and gzip
      // and hoisting see one string
      fs.sort((p, q) => +p.div - +q.div || order(p.e, q.e));
      const out = scaled(
        c,
        fs.length ? (fs.length === 1 && !fs[0].div ? fs[0].e : { k: "prod", fs }) : null,
      );
      // k*(x + y) or k*x + k*y, whichever is shorter
      const only = fs.length === 1 && !fs[0].div ? fs[0].e : null;
      if (c !== 1 && only?.k === "sum") {
        const spread = normalize({
          k: "sum",
          terms: only.terms.map((t) => ({
            s: t.s,
            e: {
              k: "prod",
              fs: [
                { e: num(c), div: false },
                { e: t.e, div: false },
              ],
            },
          })),
        });
        if (print(spread).length <= print(out).length) return spread;
      }
      return out;
    }
    case "sum": {
      const parts = e.terms.map((t) => ({ s: t.s, e: normalize(t.e) }));
      // k*(x + y) inside a sum can also be spelled out into it; keep the shorter
      const a = sumOf(parts, false),
        b = sumOf(parts, true);
      return print(b).length <= print(a).length ? b : a;
    }
    case "call": {
      let args = e.args.map(normalize);
      const f = e.f;
      if ((f === "min" || f === "max") && args.length) {
        args = args.flatMap((a) => (a.k === "call" && a.f === f ? a.args : [a]));
        const nums = args.filter(isNum).map((a) => a.v);
        const seen = new Set<string>();
        args = args.filter((a) => !isNum(a) && !seen.has(key(a)) && seen.add(key(a)));
        if (nums.length) args.push(num(FOLD[f](...nums)));
        if (args.length === 1) return args[0];
        // max(min(x,hi),lo) and min(max(x,lo),hi) are clamp(lo,x,hi)
        const inner = f === "max" ? "min" : "max";
        const bound = args.find(isNum);
        const nest = args.filter((a) => a.k === "call" && a.f === inner);
        if (bound && args.length === 2 && nest.length === 1) {
          const n = nest[0] as { k: "call"; f: string; args: Node[] };
          const other = n.args.find(isNum);
          if (other) {
            const rest = n.args.filter((a) => a !== other);
            const x = rest.length === 1 ? rest[0] : { k: "call" as const, f: inner, args: rest };
            const [lo, hi] = f === "max" ? [bound.v, other.v] : [other.v, bound.v];
            if (lo <= hi) return { k: "call", f: "clamp", args: [num(lo), x, num(hi)] };
          }
        }
      }
      // hypot ignores signs
      if (f === "hypot")
        args = args.map((a) => (coef(a)[0] < 0 ? scaled(-coef(a)[0], coef(a)[1]) : a));
      if (f in FOLD && args.every(isNum)) return num(FOLD[f](...args.map((a) => a.v)));
      return { k: "call", f, args };
    }
  }
};

// --- factoring -----------------------------------------------------------------
/**
 * Pull a shared factor out of a sum whenever that prints shorter:
 * .3*b*b + .2*a*b - .1*b becomes b*(.3*b + .2*a - .1), and repeating that on what is
 * left gives Horner's form for a polynomial. Same value, fewer bytes.
 */
const without = (e: Node, name: string): Node | null => {
  if (e.k === "id") return e.n === name ? num(1) : null;
  if (e.k !== "prod") return null;
  const i = e.fs.findIndex((f) => !f.div && f.e.k === "id" && f.e.n === name);
  if (i < 0) return null;
  const fs = e.fs.filter((_, j) => j !== i);
  return fs.length === 1 && !fs[0].div ? fs[0].e : { k: "prod", fs };
};
export const factorOut = (e: Node): Node => {
  if (e.k === "call") return { ...e, args: e.args.map(factorOut) };
  if (e.k === "prod") return { ...e, fs: e.fs.map((f) => ({ ...f, e: factorOut(f.e) })) };
  if (e.k !== "sum") return e;
  let best: Node = { ...e, terms: e.terms.map((t) => ({ ...t, e: factorOut(t.e) })) };
  for (;;) {
    const cur = best as Extract<Node, { k: "sum" }>;
    const names = new Set<string>();
    for (const t of cur.terms)
      if (t.e.k === "prod") t.e.fs.forEach((f) => !f.div && f.e.k === "id" && names.add(f.e.n));
      else if (t.e.k === "id") names.add(t.e.n);
    let next: Node | null = null;
    for (const name of names) {
      const inside = cur.terms.filter((t) => without(t.e, name));
      if (inside.length < 2) continue;
      const rest = cur.terms.filter((t) => !inside.includes(t));
      const inner = factorOut(
        normalize({ k: "sum", terms: inside.map((t) => ({ s: t.s, e: without(t.e, name)! })) }),
      );
      const pulled = normalize({
        k: "prod",
        fs: [
          { e: { k: "id", n: name }, div: false },
          { e: inner, div: false },
        ],
      });
      const cand: Node = rest.length ? { k: "sum", terms: [{ s: 1, e: pulled }, ...rest] } : pulled;
      // normalize may re-merge; keep the factored shape unless it isn't shorter
      if (print(cand).length < print(next ?? best).length) next = cand;
    }
    if (!next) return best;
    best = next;
    if (best.k !== "sum") return best;
  }
};

// --- printing ------------------------------------------------------------------
export const fmt = (v: number) =>
  (+v.toPrecision(10)).toString().replace(/^0\./, ".").replace(/^-0\./, "-.");

export const print = (e: Node): string => {
  switch (e.k) {
    case "num":
      return fmt(e.v);
    case "id":
      return e.n;
    case "call":
      return `${e.f}(${e.args.map(print).join(",")})`;
    case "sum": {
      // Each term as a sign and unsigned text: a term may carry its sign as a factor
      // (-1*x, -.5*x) rather than in t.s.
      const terms = e.terms.map((t) => {
        let s = print(t.e),
          sign = t.s;
        if (s.startsWith("-")) {
          sign = -sign;
          s = s.startsWith("-1*") ? s.slice(3) : s.slice(1);
        }
        return { sign, s };
      });
      // Lead with a positive term where there is one: -1*x + y costs what y - x doesn't.
      const at = terms.findIndex((t) => t.sign > 0 || /^[\d.]/.test(t.s));
      if (at > 0) terms.unshift(...terms.splice(at, 1));
      return terms
        .map(({ sign, s }, i) => {
          if (i) return `${sign < 0 ? " - " : " + "}${s}`;
          // a leading minus: anything starting with a number takes it (-.9*a), anything
          // else needs -1* (-a would be an identifier)
          return sign > 0 ? s : /^[\d.]/.test(s) ? `-${s}` : `-1*${s}`;
        })
        .join("");
    }
    case "prod":
      return e.fs
        .map((f, i) => {
          const s = f.e.k === "sum" || (f.div && f.e.k === "prod") ? `(${print(f.e)})` : print(f.e);
          return i ? `${f.div ? "/" : "*"}${s}` : f.div ? `1/${s}` : s;
        })
        .join("");
  }
};

/** normalized text of an expression */
export const tidy = (src: string) => print(factorOut(normalize(parse(src))));

/** the same, ready to be one channel of a relative colour: calc() only if needed */
export const channel = (src: string) => {
  const e = factorOut(normalize(parse(src)));
  const s = print(e);
  return e.k === "num" || e.k === "id" || e.k === "call" ? s : `calc(${s})`;
};

/** the same, ready to be a factor of a product: parenthesised only if it's a sum */
export const factor = (src: string) => {
  const e = factorOut(normalize(parse(src)));
  return e.k === "sum" ? `(${print(e)})` : print(e);
};

// --- evaluating ------------------------------------------------------------------
/**
 * JS source for a node. Numbers can be swapped for parameters: `param(node)` returns
 * a JS expression to use instead, or undefined to inline the value.
 */
export const toJs = (e: Node, param: (n: Node) => string | undefined = () => undefined): string => {
  switch (e.k) {
    case "num":
      return param(e) ?? `(${e.v})`;
    case "id":
      return e.n;
    case "call":
      return `${e.f}(${e.args.map((a) => toJs(a, param)).join(",")})`;
    case "sum":
      return `(${e.terms.map((t) => `${t.s < 0 ? "-" : "+"}${toJs(t.e, param)}`).join("")})`;
    case "prod":
      return `(${e.fs.map((f, i) => `${i ? (f.div ? "/" : "*") : f.div ? "1/" : ""}${toJs(f.e, param)}`).join("")})`;
  }
};
export const CSS_FNS: Record<string, (...x: number[]) => number> = FOLD;
