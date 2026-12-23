// Building letters a sign does not have out of pieces of the letters it does have.
// Everything works on upright soft masks at R pixels per cap height.
import { draw, inkBox } from './pen.js';
import { sample, clamp } from './img.js';

export const R = 160;

const blank = (w, y0, y1) => ({ w: Math.round(w), h: Math.round((y1 - y0) * R), y0, y1, data: new Float32Array(Math.round(w) * Math.round((y1 - y0) * R)) });
const copy = (g) => ({ ...g, data: g.data.slice() });
const flipH = (g) => { const o = copy(g); for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) o.data[y * g.w + x] = g.data[y * g.w + g.w - 1 - x]; return o; };
/** Mirror top to bottom around height c. */
const flipV = (g, c = 0.5) => { const o = copy(g); for (let y = 0; y < g.h; y++) o.data.set(g.data.subarray((g.h - 1 - y) * g.w, (g.h - y) * g.w), y * g.w); o.y0 = 2 * c - g.y1; o.y1 = 2 * c - g.y0; return o; };
const row = (g, y) => Math.round((g.y1 - y) * R); // height -> pixel row
/** Clear a rectangle; x in pixels, y in cap heights. */
const clear = (g, x0, x1, y0, y1) => { const o = copy(g); for (let y = Math.max(0, row(g, y1)); y < Math.min(g.h, row(g, y0)); y++) for (let x = Math.max(0, Math.round(x0)); x < Math.min(g.w, Math.round(x1)); x++) o.data[y * g.w + x] = 0; return o; };
/** Paste b onto a, keeping the darker of the two. dx in pixels. */
const put = (a, b, dx = 0) => { const dy = row(a, b.y1); for (let y = 0; y < b.h; y++) { const Y = y + dy; if (Y < 0 || Y >= a.h) continue; for (let x = 0; x < b.w; x++) { const X = x + Math.round(dx); if (X < 0 || X >= a.w) continue; const o = Y * a.w + X, v = b.data[y * b.w + x]; if (v > a.data[o]) a.data[o] = v; } } return a; };
/** Rebuild with new pixel lookups; fx, fy map output pixel -> source pixel. */
const remap = (g, w, y0, y1, fx, fy) => { const o = blank(w, y0, y1); for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) o.data[y * o.w + x] = sample(g.data, g.w, g.h, fx(x), fy(y)); return o; };

export function buildParts(seen, pen) {
  // letters painted a little high or low are first set back on the lines, or their neighbours inherit the slip
  const known = {};
  for (const [c, g] of Object.entries(seen)) known[c] = /[A-Z0-9]/.test(c) && (g.y0 || g.y1 !== 1) ? remap(g, g.w, 0, 1, (x) => x, (y) => (y + 0.5) * (g.h / R) - 0.5) : g;
  const G = (c) => known[c];
  const v = pen.v * R, hb = pen.h, W = pen.waist;
  const width = (c) => inkBox(c, pen).w * R;
  const made = {};
  const add = (ch, from, mask) => { if (!known[ch] && !made[ch] && mask) made[ch] = { mask, from: [...new Set(from)] }; };
  const get = (c) => known[c] || (made[c] && made[c].mask);
  const src = (c) => (known[c] ? [c] : made[c] ? made[c].from : []);
  /** Pen strokes of one letter, limited to a region: used for a leg, a tail or a crossbar. */
  const stroke = (c, w, x0, x1, y0, y1) => {
    const d = draw(c, pen, R, { width: w / R });
    let g = { w: d.w, h: d.h, y0: d.y0, y1: d.y1, data: d.data };
    g = clear(g, 0, x0 * d.w, -1, 2); g = clear(g, x1 * d.w, d.w, -1, 2);
    g = clear(g, 0, d.w, y1, 2); return clear(g, 0, d.w, -1, y0);
  };
  const stemOf = () => {
    if (pen.serif) return null;
    for (const c of 'IHNLFEPRKDBM') if (G(c)) {
      const g = G(c), w = Math.min(g.w, Math.round(v));
      const m = remap(g, w, 0, 1, (x) => x, (y) => y);
      let ink = 0;
      for (const q of m.data) ink += q;
      if (ink > 0.8 * m.data.length) return { m, c };
    }
    return null;
  };
  const stem = stemOf();

  // round family
  const half = (g, w) => { const L = Math.round(w / 2); return remap(g, w, g.y0, g.y1, (x) => (x < L ? x : w - 1 - x), (y) => y); };
  if (!get('O')) {
    if (G('C')) add('O', ['C'], half(G('C'), Math.max(G('C').w * 1.04, 2 * v + 6)));
    else if (G('G')) add('O', ['G'], half(G('G'), G('G').w * 1.02));
    else if (G('D')) { const d = flipH(G('D')); add('O', ['D'], half(d, d.w * 1.12)); }
  }
  const O = get('O');
  if (O) {
    const mouth = clear(O, O.w * 0.56, O.w, 0.31, 0.69);
    add('C', src('O'), mouth);
    if (!pen.serif) {
      const w = width('D'), m = O.w / 2;
      const d = remap(O, w, 0, 1, (x) => clamp(O.w - (w - x), m, O.w), (y) => y);
      const s = stem ? stem.m : stroke('I', v, 0, 1, 0, 1);
      add('D', [...src('O'), ...(stem ? [stem.c] : [])], put(d, s, 0));
    }
    const w = width('U');
    const mid = row(O, 0.42);
    const u = remap(O, O.w, 0, 1, (x) => x, (y) => Math.max(y, mid));
    add('U', src('O'), remap(u, w, 0, 1, (x) => (x < w / 2 ? x : O.w - (w - x)), (y) => y));
    add('Q', src('O'), put(copy(O), stroke('Q', O.w, 0.52, 1, 0, 0.36)));
    add('0', src('O'), remap(O, O.w * 0.88, 0, 1, (x) => (x < O.w * 0.44 ? x : O.w - (O.w * 0.88 - x)), (y) => y));
  }
  const C = get('C');
  if (C) add('G', src('C'), put(clear(C, C.w * 0.5, C.w, 0.31, 0.5), stroke('G', C.w, 0.5, 1, 0.2, 0.46 + hb / 2 + 0.01)));
  if (get('U') && !pen.serif) add('J', src('U'), clear(get('U'), 0, get('U').w * 0.5, 0.36, 1.1));

  // stem-and-bar family
  const barLow = W - hb / 2 - 0.02;
  if (G('E')) { add('F', ['E'], clear(G('E'), v * 1.02, G('E').w, -0.1, barLow)); add('L', ['E'], clear(G('E'), v * 1.02, G('E').w, hb * 1.12, 1.1)); }
  if (G('F')) {
    const f = G('F');
    add('E', ['F'], put(copy(f), clear(flipV(f), 0, f.w, hb * 1.3, 1.1)));
  }
  if (G('L')) {
    const l = G('L'), t = put(copy(l), flipV(l));
    add('E', ['L'], put(t, stroke('E', l.w, 0, 0.94, W - hb, W + hb)));
  }
  if (get('E')) { const e = get('E'); add('F', src('E'), clear(e, v * 1.02, e.w, -0.1, barLow)); add('L', src('E'), clear(e, v * 1.02, e.w, hb * 1.12, 1.1)); }
  if (stem) {
    add('I', [stem.c], stem.m);
    const w = width('H'), h = blank(w, 0, 1);
    put(h, stem.m, 0); put(h, flipH(stem.m), w - stem.m.w);
    add('H', [stem.c], put(h, stroke('H', w, 0, 1, W - hb, W + hb)));
  }

  // bowls
  // the leg of an R (and the waist of a B) spoils the lower right of the bowl, so that corner repeats the upper one
  for (const c of 'BR') if (G(c)) {
    const g = clear(G(c), v * 1.02, G(c).w, -0.1, W - hb / 2 - 0.01), top = row(g, 1), low = Math.min(g.h - 1, row(g, W - hb / 2)), x0 = Math.round(0.56 * g.w);
    for (let y = Math.ceil((top + low) / 2); y <= low; y++) for (let x = x0; x < g.w; x++) g.data[y * g.w + x] = g.data[Math.max(0, top + low - y) * g.w + x];
    add('P', [c], g);
  }
  if (get('P')) {
    const p = get('P'), w = width('R');
    if (G('P') || G('B')) add('R', src('P'), put(put(blank(Math.max(w, p.w), 0, 1), p), stroke('R', Math.max(w, p.w), 0.3, 1, 0, W)));
    const cut = W - hb / 2 - 0.02;
    const low = remap(p, p.w * 1.06, 0, 1, (x) => (x < v ? x : v + (x - v) / 1.06), (y) => { const u = 1 - y / R; return u < W ? ((u / W) * (1 - cut)) * R : -50; });
    if (G('P') || G('R')) add('B', src('P'), put(put(blank(p.w * 1.06, 0, 1), p), clear(low, 0, low.w, W + hb / 2, 1.1)));
  }
  // diagonals
  if (G('V')) add('A', ['V'], put(flipV(G('V')), stroke('A', G('V').w, 0.14, 0.86, 0.32 - hb * 0.45, 0.32 + hb * 0.55)));
  // figures
  const turn = (g) => flipH(flipV(g));
  if (G('6')) add('9', ['6'], turn(G('6')));
  if (G('9')) add('6', ['9'], turn(G('9')));
  if (G('0')) add('O', ['0'], remap(G('0'), G('0').w * 1.14, 0, 1, (x) => { const w = G('0').w; return x < w / 2 ? x : x > w * 0.64 ? x - w * 0.14 : w / 2; }, (y) => y));

  // lower case
  const xh = pen.xh, D = pen.desc, A = pen.asc;
  const crop = (g, y0, y1) => { const o = blank(g.w, y0, y1); return put(o, g); };
  const pole = (y0, y1) => { const s = G('l') || (stem && stem.m); if (s) return { m: remap(s, Math.min(s.w, Math.round(v)), y0, y1, (x) => x, () => s.h / 2), c: G('l') ? 'l' : stem.c }; const g = blank(v, y0, y1); g.data.fill(1); return { m: g, c: null }; };
  if (!get('o')) for (const c of 'ce') if (G(c)) { add('o', [c], half(G(c), G(c).w * 1.04)); break; }
  const turnX = (g, y0, y1) => crop(flipH(flipV(g, xh / 2)), y0, y1);
  if (G('n')) add('u', ['n'], turnX(G('n'), 0, xh));
  if (G('u')) add('n', ['u'], turnX(G('u'), 0, xh));
  if (G('h')) add('n', ['h'], crop(clear(G('h'), 0, G('h').w, xh, 2), 0, xh));
  for (const [a, b, f] of [['b', 'd', 'h'], ['d', 'b', 'h'], ['p', 'q', 'h'], ['q', 'p', 'h'], ['b', 'p', 'v'], ['p', 'b', 'v'], ['d', 'q', 'v'], ['q', 'd', 'v'], ['b', 'q', 'r'], ['q', 'b', 'r'], ['d', 'p', 'r'], ['p', 'd', 'r']]) {
    if (!G(a) || get(b)) continue;
    const g = G(a), up = 'bd'.includes(b), y0 = up ? 0 : -D, y1 = up ? A : xh;
    let m = f === 'h' ? flipH(g) : f === 'v' ? flipV(g, xh / 2) : flipH(flipV(g, xh / 2));
    m = crop(m, y0, y1);
    if (f !== 'h' && up) put(m, pole(xh / 2, A).m, b === 'b' ? 0 : m.w - v); // descenders are shorter than ascenders
    add(b, [a], m);
  }
  const o = get('o');
  if (o) {
    add('c', src('o'), clear(o, o.w * 0.56, o.w, xh * 0.33, xh * 0.67));
    for (const b of 'bdpq') if (!get(b)) {
      const up = 'bd'.includes(b), y0 = up ? 0 : -D, y1 = up ? A : xh, p = pole(y0, y1), w = Math.round(o.w * 1.02);
      const m = put(blank(w, y0, y1), o, 'bp'.includes(b) ? w - o.w : 0);
      add(b, [...src('o'), ...(p.c ? [p.c] : [])], put(m, p.m, 'bp'.includes(b) ? 0 : w - p.m.w));
    }
  }
  const n = get('n');
  if (n) {
    add('u', src('n'), turnX(n, 0, xh));
    add('h', src('n'), put(put(blank(n.w, 0, A), n), pole(0, A).m));
    const w = Math.round(2 * n.w - v * 1.05 - n.w * 0.14);
    const squeeze = remap(n, n.w * 0.93, 0, xh, (x) => (x < n.w * 0.5 ? x : x + n.w * 0.07), (y) => y);
    add('m', src('n'), put(put(blank(w, 0, xh), squeeze), squeeze, w - squeeze.w));
  }
  return made;
}
