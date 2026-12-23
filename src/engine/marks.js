// Letters with a mark, for names and prices: Café, Señor, £5. The letter is the font's own, the mark is cut with its pen.
import { SKELETON } from './skeleton.js';

// money signs, in the path language of skeleton.js
const M = {
  '£': [0.62, 'M.95,.78 v.62,1 h.28,.7 L.28,.32 v0,0 L1,0 M.02,.46 L.74,.46'],
  '€': [0.72, 'M1,.79 v.62,1 h.18,.5 v.62,0 h1,.21 M0,.61 L.74,.61 M0,.39 L.7,.39'],
  '¥': [0.72, 'M0,1 L.5,.5 L1,1 m.5,.5 L.5,0 M.1,.42 L.9,.42 M.1,.2 L.9,.2'],
};
for (const [k, [r, d]] of Object.entries(M)) SKELETON[k] ||= { r, d, z: 'punct' };
export const MONEY = Object.keys(M).join('');

const WITH = { '\u0301': 'AEIOU', '\u0300': 'AEIOU', '\u0302': 'AEIOU', '\u0308': 'AEIOU', '\u0303': 'ANO', '\u030a': 'A', '\u0327': 'C' };
/** [É, E, mark] for every marked letter, capitals first. */
export const MARKED = Object.entries(WITH).flatMap(([mark, on]) => [...on, ...on.toLowerCase()].map((c) => [(c + mark).normalize('NFC'), c, mark]));

const area = (c) => c.reduce((s, a, i) => { const b = c[(i + 1) % c.length]; return s + a.x * b.y - b.x * a.y; }, 0);
const bar = (x0, y0, x1, y1, t) => { const l = Math.hypot(x1 - x0, y1 - y0), u = (-(y1 - y0) / l) * (t / 2), v = ((x1 - x0) / l) * (t / 2); return [{ x: x0 + u, y: y0 + v }, { x: x1 + u, y: y1 + v }, { x: x1 - u, y: y1 - v }, { x: x0 - u, y: y0 - v }]; };
const disc = (x, y, r, n = 8) => { const at = (i, q) => [x + q * Math.cos((2 * Math.PI * i) / n), y + q * Math.sin((2 * Math.PI * i) / n)], far = r / Math.cos(Math.PI / n), out = []; for (let i = 0; i < n; i++) { const [px, py] = at(i, r), [cx, cy] = at(i - 0.5, far); out.push(i ? { x: px, y: py, cx, cy } : { x: px, y: py }); } const [cx, cy] = at(n - 0.5, far); out.push({ x: out[0].x, y: out[0].y, cx, cy }); return out; };

/** The mark as outlines, over (or for the cedilla, under) a letter whose middle is x and whose top is y. */
function shape(mark, x, y, cap, pen, small) {
  const t = cap * Math.min(0.13, Math.max(0.045, pen.v * 0.68)), th = cap * Math.min(0.11, Math.max(0.045, pen.h * 0.72)), tall = cap * (small ? 0.2 : 0.15), y0 = y + cap * 0.06, w = cap * 0.13, flat = pen.end === 'flat';
  if (mark === '\u0301') return [bar(x - 0.35 * w, y0, x + 0.75 * w, y0 + tall, t)];
  if (mark === '\u0300') return [bar(x - 0.75 * w, y0 + tall, x + 0.35 * w, y0, t)];
  if (mark === '\u0302') { const e = 1.15 * w, k = th * 1.25; return [[{ x: x - e, y: y0 }, { x: x - e * 0.05 - t * 0.35, y: y0 + tall }, { x: x + e * 0.05 + t * 0.35, y: y0 + tall }, { x: x + e, y: y0 }, { x: x + e - t * 0.95, y: y0 }, { x, y: y0 + tall - k }, { x: x - e + t * 0.95, y: y0 }]]; }
  if (mark === '\u0308') { const r = Math.max(t, th) * 0.56, d = Math.max(0.95 * w, r * 1.5), c = y0 + r; return [-1, 1].map((s) => (flat ? [{ x: x + s * d - r, y: c - r }, { x: x + s * d - r, y: c + r }, { x: x + s * d + r, y: c + r }, { x: x + s * d + r, y: c - r }] : disc(x + s * d, c, r))); }
  if (mark === '\u030a') { const r = cap * 0.095, i = Math.max(r * 0.35, r - th * 0.75), a = disc(x, y0 + r - cap * 0.02, r), b = disc(x, y0 + r - cap * 0.02, i); return [a, turn(b)]; }
  if (mark === '\u0303') { const e = 1.35 * w, n = 12, up = [], down = []; for (let i = 0; i <= n; i++) { const u = i / n, c = y0 + tall * 0.42 + Math.sin(u * 2 * Math.PI) * tall * 0.24; up.push({ x: x - e + 2 * e * u, y: c + th / 2 }); down.unshift({ x: x - e + 2 * e * u, y: c - th / 2 }); } return [[...up, ...down]]; }
  const k = th * 0.8, z = cap * 0.035, q = cap * 0.115; // cedilla: a short stem and a hook to the left, in one outline
  return [[{ x: x - k / 2, y: z }, { x: x + k / 2, y: z }, { x: x + k / 2, y: -0.32 * q }, { x: x + q, y: -1.0 * q, cx: x + q, cy: -0.38 * q }, { x: x - q * 0.2, y: -1.0 * q - k * 0.95, cx: x + q, cy: -1.0 * q - k * 0.95 }, { x: x - q * 0.95, y: -1.0 * q - k * 0.7 }, { x: x - q * 0.85, y: -1.0 * q + k * 0.2 }, { x: x - q * 0.15, y: -1.0 * q - k * 0.05 }, { x: x + q - k * 0.95, y: -0.98 * q, cx: x + q - k * 0.95, cy: -1.0 * q - k * 0.05 }, { x: x - k / 2, y: -0.6 * q, cx: x + q - k * 0.95, cy: -0.6 * q }]];
}
function turn(c) { // the same outline, the other way round
  const last = c[c.length - 1], shut = Math.hypot(last.x - c[0].x, last.y - c[0].y) < 0.01, out = [{ x: last.x, y: last.y }];
  for (let i = c.length - 1; i > 0; i--) { const s = c[i], q = { x: c[i - 1].x, y: c[i - 1].y }; if (s.cx !== undefined) { q.cx = s.cx; q.cy = s.cy; } out.push(q); }
  return shut ? out : out;
}

/** Adds the marked letters a font can make from the letters it has. Runs before side bearings are set. */
export function addMarks(glyph, pen, cap, slant) {
  for (const [ch, base, mark] of MARKED) {
    const g = glyph[base]; if (!g || glyph[ch]) continue;
    let own = g.contours; const small = base !== base.toUpperCase(), ys = (c) => c.map((p) => p.y);
    if (base === 'i' && mark !== '\u0327' && own.length > 1) { const stem = own.reduce((a, b) => (Math.abs(area(b)) > Math.abs(area(a)) ? b : a)), top = Math.max(...ys(stem)); own = own.filter((c) => Math.min(...ys(c)) < top); }
    const top = Math.max(...own.flatMap(ys)), up = own.flat().map((p) => p.x - slant * p.y), mid = (Math.min(...up) + Math.max(...up)) / 2, sign = Math.sign(area(own.reduce((a, b) => (Math.abs(area(b)) > Math.abs(area(a)) ? b : a))));
    let add = shape(mark, mid, top, cap, pen, small); if (Math.sign(area(add[0])) !== sign) add = add.map(turn);
    add = add.map((c) => c.map((p) => ({ x: p.x + slant * p.y, y: p.y, ...(p.cx === undefined ? {} : { cx: p.cx + slant * p.cy, cy: p.cy }) })));
    glyph[ch] = { ...g, ch, how: g.how === 'pen' ? 'pen' : 'parts', from: [base], contours: [...own.map((c) => c.map((p) => ({ ...p }))), ...add] };
  }
}
