// Single-line skeletons for the letters, drawn for this project.
// Units: x 0..1 across the letter, y 0..1 up from the baseline to the letter's own top.
// Path language: M x,y  L x,y  and two quarter turns to x,y:
//   h x,y  leaves horizontally and arrives vertically
//   v x,y  leaves vertically and arrives horizontally
// Lower-case m / l mean the end sits inside another stroke, so the pen adds no cap there.
// `W` in a y position means the waist (bar height), which is measured from the sign.
// r = width relative to cap height for a medium-weight letter. z = zone the letter lives in.

const U = {
  A: [0.78, 'M0,0 L.5,1 L1,0 m.16,.32 l.84,.32'],
  B: [0.62, 'M0,0 L0,1 L.52,1 h.93,W+.5 v.52,W L0,W M.52,W h1,W*.5 v.52,0 L0,0'],
  C: [0.7, 'M1,.74 v.53,1 h0,.5 v.53,0 h1,.26'],
  D: [0.68, 'M0,0 L0,1 L.4,1 h1,.5 v.4,0 L0,0'],
  E: [0.55, 'M1,1 L0,1 L0,0 L1,0 M0,W L.88,W'],
  F: [0.52, 'M1,1 L0,1 L0,0 M0,W L.88,W'],
  G: [0.73, 'M.97,.76 v.53,1 h0,.5 v.53,0 h1,.26 L1,.46 L.58,.46'],
  H: [0.68, 'M0,0 L0,1 M1,0 L1,1 M0,W L1,W'],
  I: [0, 'M.5,0 L.5,1'],
  J: [0.5, 'M1,1 L1,.3 v.5,0 h0,.27'],
  K: [0.66, 'M0,0 L0,1 M.96,1 l0,.36 m.34,.59 L1,0'],
  L: [0.52, 'M0,1 L0,0 L1,0'],
  M: [0.86, 'M0,0 L0,1 L.5,0 L1,1 L1,0'],
  N: [0.7, 'M0,0 L0,1 L1,0 L1,1'],
  O: [0.76, 'M.5,1 h0,.5 v.5,0 h1,.5 v.5,1'],
  P: [0.6, 'M0,0 L0,1 L.5,1 h1,W*.5+.5-.02 v.5,W-.04 L0,W-.04'],
  Q: [0.76, 'M.5,1 h0,.5 v.5,0 h1,.5 v.5,1 m.58,.26 L1,-.03'],
  R: [0.64, 'M0,0 L0,1 L.5,1 h.97,W*.5+.5 v.5,W L0,W m.5,W L1,0'],
  S: [0.62, 'M.95,.77 v.5,1 h.03,.75 v.5,.52 h1,.26 v.5,0 h0,.24'],
  T: [0.62, 'M0,1 L1,1 M.5,1 L.5,0'],
  U: [0.67, 'M0,1 L0,.36 v.5,0 h1,.36 L1,1'],
  V: [0.74, 'M0,1 L.5,0 L1,1'],
  W: [1.05, 'M0,1 L.26,0 L.5,1 L.74,0 L1,1'],
  X: [0.72, 'M0,0 L1,1 M0,1 L1,0'],
  Y: [0.72, 'M0,1 L.5,.44 L1,1 m.5,.44 L.5,0'],
  Z: [0.62, 'M0,1 L1,1 L0,0 L1,0'],
  0: [0.62, 'M.5,1 h0,.5 v.5,0 h1,.5 v.5,1'],
  1: [0.3, 'M0,.78 L1,1 L1,0'],
  2: [0.58, 'M.03,.74 v.5,1 h.96,.72 v.6,.42 L0,0 L1,0'],
  3: [0.58, 'M.03,.8 v.48,1 h.93,.76 v.45,.53 M.36,.53 L.45,.53 h1,.27 v.48,0 h0,.21'],
  4: [0.66, 'M.78,0 L.78,1 L0,.27 L1,.27'],
  5: [0.58, 'M.9,1 L.12,1 L.06,.52 M.06,.5 v.5,.64 h1,.32 v.48,0 h0,.2'],
  6: [0.6, 'M.9,.83 v.55,1 h0,.45 L0,.32 v.5,0 h1,.31 v.5,.6 h0,.32'],
  7: [0.56, 'M0,1 L1,1 L.3,0'],
  8: [0.6, 'M.5,1 h.05,.76 v.5,.53 h.95,.76 v.5,1 M.5,.53 h0,.26 v.5,0 h1,.26 v.5,.53'],
  9: [0.6, 'M.1,.17 v.45,0 h1,.55 L1,.68 v.5,1 h0,.69 v.5,.4 h1,.68'],
};
// lower case: x zone = x-height, a = ascender, d = descender
const Lc = {
  a: [0.52, 'M.06,.8 v.5,1 h1,.66 L1,0 M1,.56 L.45,.56 h0,.28 v.42,0 h1,.3', 'x'],
  b: [0.56, 'M0,A L0,0 M0,.5 v.5,1 h1,.5 v.5,0 h0,.5', 'a'],
  c: [0.5, 'M1,.76 v.53,1 h0,.5 v.53,0 h1,.24', 'x'],
  d: [0.56, 'M1,A L1,0 M1,.5 v.5,1 h0,.5 v.5,0 h1,.5', 'a'],
  e: [0.54, 'M0,.52 L1,.52 v.5,1 h0,.5 v.53,0 h.95,.22', 'x'],
  f: [0.36, 'M1,A v.42,A-.02 h.42,A-.35 L.42,0 M0,1 L.95,1', 'a'],
  g: [0.56, 'M1,1 L1,-.12 v.5,-D h.04,-D*.6 M1,.5 v.5,1 h0,.5 v.5,0 h1,.5', 'd'],
  h: [0.54, 'M0,A L0,0 M0,.55 v.5,1 h1,.6 L1,0', 'a'],
  i: [0, 'M.5,1 L.5,0 M.5,A-.02 L.5,A-.03', 'a'],
  j: [0.22, 'M1,1 L1,-.12 v.3,-D L0,-D M1,A-.02 L1,A-.03', 'ad'],
  k: [0.52, 'M0,A L0,0 M.95,1 l0,.36 m.36,.6 L1,0', 'a'],
  l: [0, 'M.5,A L.5,0', 'a'],
  m: [0.84, 'M0,1 L0,0 M0,.55 v.27,1 h.5,.62 L.5,0 M.5,.55 v.77,1 h1,.62 L1,0', 'x'],
  n: [0.54, 'M0,1 L0,0 M0,.55 v.5,1 h1,.6 L1,0', 'x'],
  o: [0.56, 'M.5,1 h0,.5 v.5,0 h1,.5 v.5,1', 'x'],
  p: [0.56, 'M0,1 L0,-D M0,.5 v.5,1 h1,.5 v.5,0 h0,.5', 'd'],
  q: [0.56, 'M1,1 L1,-D M1,.5 v.5,1 h0,.5 v.5,0 h1,.5', 'd'],
  r: [0.36, 'M0,1 L0,0 M0,.5 v.8,1 L1,1', 'x'],
  s: [0.46, 'M.93,.8 v.5,1 h.04,.75 v.5,.52 h1,.26 v.5,0 h0,.2', 'x'],
  t: [0.36, 'M.4,A*.9 L.4,.28 v.85,0 L1,0 M0,1 L.95,1', 'a'],
  u: [0.54, 'M0,1 L0,.4 v.5,0 h1,.45 M1,1 L1,0', 'x'],
  v: [0.54, 'M0,1 L.5,0 L1,1', 'x'],
  w: [0.8, 'M0,1 L.26,0 L.5,1 L.74,0 L1,1', 'x'],
  x: [0.54, 'M0,0 L1,1 M0,1 L1,0', 'x'],
  y: [0.54, 'M0,1 l.55,.04 M1,1 L.28,-D', 'd'],
  z: [0.5, 'M0,1 L1,1 L0,0 L1,0', 'x'],
};
const P = {
  '.': [0, 'M.5,0 L.5,.01'],
  ',': [0.08, 'M.8,.02 L.2,-.14'],
  '!': [0, 'M.5,1 L.5,.34 M.5,0 L.5,.01'],
  '?': [0.5, 'M.03,.76 v.5,1 h1,.74 v.5,.42 L.5,.3 M.5,0 L.5,.01'],
  '-': [0.3, 'M0,.45 L1,.45'],
  "'": [0, 'M.5,1 L.5,.8'],
  ':': [0, 'M.5,.62 L.5,.63 M.5,0 L.5,.01'],
  '&': [0.76, 'M1,.42 v.42,0 h0,.26 v.36,.56 h.72,.8 v.45,1 h.18,.8 v.36,.56 L1,0'],
  '/': [0.42, 'M0,0 L1,1'],
  '+': [0.5, 'M0,.45 L1,.45 M.5,.72 L.5,.18'],
  '(': [0.26, 'M1,1 h0,.5 v1,0'],
  ')': [0.26, 'M0,1 h1,.5 v0,0'],
  '%': [0.92, 'M.2,1 h0,.77 v.2,.54 h.4,.77 v.2,1 M.8,.46 h.6,.23 v.8,0 h1,.23 v.8,.46 M.24,0 L.76,1'],
  '$': [0.62, 'M.95,.7 v.5,.87 h.03,.68 v.5,.51 h1,.32 v.5,.13 h0,.3 m.5,.87 L.5,1 m.5,.13 L.5,0'],
  '@': [1, 'M.68,.7 L.68,.42 v.84,.27 h1,.52 v.5,1 h0,.5 v.5,0 L.8,.03 M.68,.5 v.48,.72 h.3,.5 v.48,.28 h.68,.5'],
  '‘': [0.08, 'M.2,1 L.8,.8'],
  '’': [0.08, 'M.8,1 L.2,.8'],
  '“': [0.44, 'M0,1 L.16,.8 M.84,1 L1,.8'],
  '”': [0.44, 'M.16,1 L0,.8 M1,1 L.84,.8'],
};

export const SKELETON = {};
for (const [k, [r, d]] of Object.entries(U)) SKELETON[k] = { r, d, z: 'cap' };
for (const [k, [r, d, z]] of Object.entries(Lc)) SKELETON[k] = { r, d, z };
for (const [k, [r, d]] of Object.entries(P)) SKELETON[k] = { r, d, z: 'punct' };

export const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const DIGITS = '0123456789';
export const LOWER = 'abcdefghijklmnopqrstuvwxyz';
export const PUNCT = Object.keys(P).join('');

const cache = new Map();
/** Parse once into a list of strokes; numbers stay as small functions of the waist, ascender, descender. */
export function strokesOf(ch) {
  if (cache.has(ch)) return cache.get(ch);
  const { d } = SKELETON[ch];
  const strokes = [];
  let cur = null;
  for (const [, op, a, b] of d.matchAll(/([MLmlhv])\s*([^,\s]+),([^\sMLmlhv]+)/g)) {
    const pt = [expr(a), expr(b)];
    if (op === 'M' || op === 'm') strokes.push((cur = [{ op, pt }]));
    else cur.push({ op, pt });
  }
  cache.set(ch, strokes);
  return strokes;
}
function expr(s) {
  if (!/[WAD]/.test(s)) { const v = parseFloat(s); return () => v; }
  // tiny linear grammar: sum of terms, each term a product; W+.5 on B means "halfway up from the waist"
  if (s === 'W+.5') return (e) => (1 + e.W) / 2;
  const terms = s.replace(/-/g, '+-').split('+').filter(Boolean).map((t) => {
    const neg = t[0] === '-';
    const f = (neg ? t.slice(1) : t).split('*');
    return (e) => (neg ? -1 : 1) * f.reduce((m, q) => m * (q in e ? e[q] : parseFloat(q)), 1);
  });
  return (e) => terms.reduce((t, f) => t + f(e), 0);
}
