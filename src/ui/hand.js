// A letter drawn on the screen -> the outline of one letter in the font. The pen is as thick as the sign's own strokes, so
// the new letter has the sign's weight. (A photo of a painted letter was tried too: see docs/SHARE.md for why it lost.)
import { contours, loopArea } from '../engine/trace.js';
import { extent } from './glyph.js';
const CAP = 700, K = 0.4; // mask pixels to a font unit
const FRAME = { x: -200, y: 1000, w: 1500, h: 1350 }; // the piece of the em the pen can reach, y is its top

/** How thick the sign's strokes are, upright and lying, and whether they end flat. Measured on the letters themselves. */
export function penOf(font, char, own = '') {
  const round = 'BCDGJOPQRSU&@0235689abcdegopqsu'.includes(char) && font.has('O'); // round strokes are often thinner than stems: go by the O
  const across = [], down = [], c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  c.canvas.width = c.canvas.height = 420;
  const runs = (data, step, from, out) => { let n = 0; for (let i = 0, o = from; i < 420; i++, o += step) if (data[o + 3] > 127) n++; else { if (n) out.push(n * 2); n = 0; } };
  const draw = (ch) => { c.clearRect(0, 0, 420, 420); c.save(); c.scale(0.5, 0.5); c.translate(20, 780); c.fill(shapePath(font.shape(ch).loops)); c.restore(); return c.getImageData(0, 0, 420, 420).data; };
  for (const ch of round ? 'O' : 'HIT') if (font.has(ch)) runs(draw(ch), 4, 4 * 420 * Math.round((780 - 200) / 2), across);
  for (const ch of round ? 'O' : 'ETLH') if (font.has(ch)) { const { box } = font.shape(ch), x = { T: 0.15, O: 0.5 }[ch] || 0.7; runs(draw(ch), 4 * 420, 4 * Math.round((20 + box[0] + (box[2] - box[0]) * x) / 2), down); }
  const mid = (a, or) => (a.length ? a.sort((x, y) => x - y)[a.length >> 1] : or), v = mid(across, 110), i = font.shape('I').loops[0] || [];
  // A sign painted thick on one side and thin on the other needs two brushes. Seen on its own letters, halfway up: a thick run beside a thin one.
  const two = [...'ODQGUNHR'].filter((ch) => own.includes(ch) && font.has(ch)).map((ch) => { const a = []; runs(draw(ch), 4, 4 * 420 * Math.round((780 - 350) / 2), a); return [Math.min(...a), Math.max(...a), a.length]; }).filter(([lo, hi, n]) => n > 1 && lo < 0.45 * hi);
  if (two.length) return { v: mid(two.map((t) => t[1]), v), h: Math.min(v, mid(down, v)), flat: true, thin: Math.max(14, mid(two.map((t) => t[0]), 20)) };
  return { v, h: Math.min(v, mid(down, v)), flat: i.length / 3 <= 14 };
}
function shapePath(loops) { // canvas path, y upwards turned down
  const p = new Path2D();
  for (const l of loops) { const n = l.length / 3, at = (i) => { const k = 3 * (((i % n) + n) % n); return [l[k], -l[k + 1], l[k + 2]]; }; let [x, y] = at(0); p.moveTo(x, y);
    for (let i = 1; i <= n; i++) { const q = at(i); if (q[2]) p.lineTo(q[0], q[1]); else { const e = at(i + 1); p.quadraticCurveTo(q[0], q[1], e[0], e[1]); i++; } } p.closePath(); }
  return p;
}

const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/**
 * A finger shakes; a sign painter's arm does not. The line is evened out, a nearly straight one becomes straight (and
 * upright or level when it nearly is), and the rest is redrawn with as few long curves as stay close to it.
 * -> cubic pieces [[p0, c1, c2, p3], ...]
 */
export function steady(raw, close = 15) {
  const even = [raw[0]]; for (const q of raw) { let a = even.at(-1); for (let l = far(a, q); l >= 8; l = far(a, q)) even.push((a = mix(a, q, 8 / l))); }
  if (even.length < 4) return [[raw[0], raw[0], raw.at(-1), raw.at(-1)]];
  const n = even.length, p = even.map((_, i) => { let x = 0, y = 0, w = 0; const r = Math.min(9, i, n - 1 - i); for (let k = -r; k <= r; k++) { const g = Math.exp(-(k * k) / 32); x += g * even[i + k][0]; y += g * even[i + k][1]; w += g; } return [x / w, y / w]; });
  const a = p[0], b = p[n - 1], len = far(a, b), off = (q) => Math.abs((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / (len || 1);
  if (len > 40 && len > 0.93 * 8 * n && Math.max(...p.map(off)) < 0.055 * len) {
    const dx = Math.abs(b[0] - a[0]), dy = Math.abs(b[1] - a[1]), m = mix(a, b, 0.5), [s, e] = dx < 0.12 * dy ? [[m[0], a[1]], [m[0], b[1]]] : dy < 0.12 * dx ? [[a[0], m[1]], [b[0], m[1]]] : [a, b];
    return [[s, mix(s, e, 1 / 3), mix(s, e, 2 / 3), e]];
  }
  const dir = (i, j) => { const l = far(p[i], p[j]) || 1; return [(p[j][0] - p[i][0]) / l, (p[j][1] - p[i][1]) / l]; };
  return curve(p, 0, n - 1, dir(0, Math.min(4, n - 1)), dir(n - 1, Math.max(0, n - 5)), close, dir);
}
/** Least-squares cubic through p[i..j] with given end directions; split at the worst point if it strays. (Schneider, 1990) */
function curve(p, i, j, t0, t1, close, dir) {
  const a = p[i], b = p[j], N = j - i, third = far(a, b) / 3, end = (s, t) => [[a[0] + t0[0] * s, a[1] + t0[1] * s], [b[0] + t1[0] * t, b[1] + t1[1] * t]];
  if (N < 5) return [[a, ...end(third, third), b]];
  const at = (c1, c2, u) => { const v = 1 - u, k = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u]; return [0, 1].map((d) => k[0] * a[d] + k[1] * c1[d] + k[2] * c2[d] + k[3] * b[d]); };
  let us = Array.from({ length: N + 1 }, (_, k) => k / N), best;
  for (let turn = 0; turn < 5; turn++) {
    let c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0;
    us.forEach((u, k) => { const v = 1 - u, b1 = 3 * v * v * u, b2 = 3 * v * u * u, base = [0, 1].map((d) => p[i + k][d] - a[d] * (v * v * v + b1) - b[d] * (b2 + u * u * u)); c00 += b1 * b1; c01 += b1 * b2 * (t0[0] * t1[0] + t0[1] * t1[1]); c11 += b2 * b2; x0 += b1 * (base[0] * t0[0] + base[1] * t0[1]); x1 += b2 * (base[0] * t1[0] + base[1] * t1[1]); });
    const det = c00 * c11 - c01 * c01; let s = (x0 * c11 - x1 * c01) / det, t = (c00 * x1 - c01 * x0) / det; if (!(s > 0.1 * third && t > 0.1 * third)) s = t = third;
    const [c1, c2] = end(s, t), line = Array.from({ length: 61 }, (_, k) => at(c1, c2, k / 60)); let worst = 0, where = i + (N >> 1);
    us = us.map((_, k) => { let d = 1e9, u = 0; line.forEach((q, m) => { const e = far(q, p[i + k]); if (e < d) { d = e; u = m / 60; } }); if (d > worst) { worst = d; where = i + k; } return u; });
    if (!best || worst < best.worst) best = { worst, where, c1, c2 };
  }
  if (best.worst < close) return [[a, best.c1, best.c2, b]];
  const m = Math.max(i + 3, Math.min(j - 3, best.where)), t = dir(Math.max(i, m - 3), Math.min(j, m + 3));
  return [...curve(p, i, m, t0, [-t[0], -t[1]], close, dir), ...curve(p, m, j, t, t1, close, dir)];
}

/**
 * Lay the strokes down on a canvas whose units are font units. The pen is `v` thick going up and down and `h` going across,
 * and is always cut square to the way it is moving. One path, all pieces wound the same way, so no seams show.
 */
export function ink(c, strokes, brush) {
  c.beginPath();
  const round = (x, y, r) => { c.moveTo(x + r, -y); c.arc(x, -y, r, 0, 2 * Math.PI); };
  for (const s of strokes) {
    const pen = s.thin && brush.thin ? { v: brush.thin, h: brush.thin, flat: false } : brush;
    if (s.dot) { round(...s.curves[0][0], pen.v / 2); continue; }
    const p = [s.curves[0][0]];
    for (const [a, b, d, e] of s.curves) for (let i = 1, n = Math.max(1, Math.ceil((far(a, b) + far(b, d) + far(d, e)) / 10)); i <= n; i++) { const t = i / n, u = 1 - t, q = [0, 1].map((k) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * d[k] + t * t * t * e[k]); if (far(p.at(-1), q) > 0.5) p.push(q); }
    const half = p.map((_, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = far(a, b) || 1, dx = (b[0] - a[0]) / l, dy = (b[1] - a[1]) / l, t = Math.hypot(pen.v * dy, pen.h * dx) / 2; return [-dy * t, dx * t, t]; });
    for (let i = 1; i < p.length; i++) {
      const [a, b, m, n] = [p[i - 1], p[i], half[i - 1], half[i]], quad = [[a[0] + m[0], a[1] + m[1]], [b[0] + n[0], b[1] + n[1]], [b[0] - n[0], b[1] - n[1]], [a[0] - m[0], a[1] - m[1]]];
      const area = quad.reduce((v, q, k) => v + q[0] * quad[(k + 1) % 4][1] - quad[(k + 1) % 4][0] * q[1], 0); // on the canvas y runs down, so a circle there is a negative turn here
      (area > 0 ? quad.reverse() : quad).forEach((q, k) => (k ? c.lineTo(q[0], -q[1]) : c.moveTo(q[0], -q[1]))); c.closePath();
      if (!pen.flat || (i < p.length - 1 && Math.min(far(b, p[0]), far(b, p.at(-1))) > n[2])) round(...b, n[2] * (i < p.length - 1 ? 0.98 : 1));
    }
    if (!pen.flat) round(...p[0], half[0][2]);
  }
  c.fill();
}
function fromStrokes(strokes, pen) {
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), w = (c.canvas.width = FRAME.w * K), h = (c.canvas.height = FRAME.h * K);
  c.scale(K, K); c.translate(-FRAME.x, FRAME.y); ink(c, strokes, pen); const d = c.getImageData(0, 0, w, h).data;
  return { w, h, data: Float32Array.from({ length: w * h }, (_, i) => d[4 * i + 3] / 255) };
}

/** Drawn about as tall as the old letter: make it exactly that tall. Much smaller or taller was meant, so it stays. */
function snap(strokes, pen, old) {
  const ends = strokes.flatMap((s) => s.curves.flatMap(([a, b, d, e]) => [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1].map((t) => (1 - t) ** 3 * a[1] + 3 * (1 - t) ** 2 * t * b[1] + 3 * (1 - t) * t * t * d[1] + t ** 3 * e[1]))), lo = Math.min(...ends), hi = Math.max(...ends), room = old[3] - old[1] - pen.h, k = room / (hi - lo);
  if (!(room > 0 && k > 0.75 && k < 1.35)) return null;
  const to = ([x, y]) => [x * k, (y - lo) * k + old[1] + pen.h / 2];
  return strokes.map((s) => ({ ...s, curves: s.curves.map((c) => c.map(to)) }));
}

/** Strokes -> the new letter, on the same line as the old one and with the same room at its sides. */
export function toShape(strokes, pen, old, { ascent, descent }) {
  const was = extent(old.loops), fitted = snap(strokes, pen, was), mask = fromStrokes(fitted || strokes, pen);
  for (let y = 0; y < mask.h; y++) { const up = FRAME.y - y / K; if (up > ascent - 6 || up < descent + 6) mask.data.fill(0, y * mask.w, (y + 1) * mask.w); } // nothing may leave the font's own line
  const rings = outline(mask).filter((l) => l.length > 8); if (!rings.length) return null;
  const now = extent(rings), k = fitted ? (was[3] - was[1]) / (now[3] - now[1]) : 1, area = (l) => { let s = 0; for (let i = 0; i < l.length; i += 3) { const j = (i + 3) % l.length; s += l[i] * l[j + 1] - l[j] * l[i + 1]; } return s; };
  const moved = rings.map((l) => l.map((v, i) => (i % 3 === 0 ? Math.round((v - now[0]) * k + was[0]) : i % 3 === 1 ? Math.round(fitted ? (v - now[1]) * k + was[1] : v) : v)));
  const big = moved.reduce((a, l) => (Math.abs(area(l)) > Math.abs(area(a)) ? l : a)), back = (l) => { const out = []; for (let i = l.length - 3; i >= 0; i -= 3) out.push(l[i], l[i + 1], l[i + 2]); return out; };
  const loops = area(big) > 0 ? moved.map(back) : moved; // outer loops run clockwise
  return { adv: Math.round(was[0] + (now[2] - now[0]) * k + old.adv - was[2]), box: extent(loops).map(Math.round), loops };
}
/**
 * Round the edge of the ink, as flat TrueType points. The tracer for signs is not used here: it joins its pieces at slightly
 * different angles, which hides in a photo's grain but shows as a many-sided edge on clean ink, and more pieces only make more
 * bends. Between two corners only control points are written; TrueType puts the point halfway itself, so nothing can bend there.
 */
function outline(mask, each = 0.36) {
  const all = contours(mask), most = Math.max(0, ...all.map((l) => Math.abs(loopArea(l))));
  const rings = all.filter((l) => Math.abs(loopArea(l)) >= Math.min(0.0012 * (CAP * K) ** 2, most / 2)).map((l) => {
    const raw = evenly(l.map(([x, y]) => [x / K, FRAME.y - y / K]), 4), n = raw.length, wrap = (i) => ((i % n) + n) % n;
    const bend = (p, i, k, gap) => { const [a, b, c, d] = [i - gap - k, i - gap, i + gap, i + gap + k].map((j) => p[wrap(j)]), u = [b[0] - a[0], b[1] - a[1]], v = [d[0] - c[0], d[1] - c[1]]; return Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])); };
    const turn = raw.map((_, i) => bend(raw, i, 3, 1)), corner = turn.map((t, i) => t > 1 && [-4, -3, -2, -1, 1, 2, 3, 4].every((k) => t > turn[wrap(i + k)] || (t === turn[wrap(i + k)] && k > 0))); // the round end of a thin pen turns less than this
    // the grain of the pixels is evened out, up to a corner and never across one
    const p = raw.map((_, i) => { let r = 0, x = 0, y = 0, w = 0; while (r < 9 && !corner[wrap(i + r)] && !corner[wrap(i - r)]) r++; for (let k = -r; k <= r; k++) { const g = Math.exp(-(k * k) / 18), q = raw[wrap(i + k)]; x += g * q[0]; y += g * q[1]; w += g; } return [x / w, y / w]; });
    corner.forEach((is, i) => { if (!is) return; // pixels round a corner off: put it back where its two sides meet
      const [a, b, c, d] = [-7, -2, 2, 7].map((k) => raw[wrap(i + k)]), u = [b[0] - a[0], b[1] - a[1]], v = [d[0] - c[0], d[1] - c[1]], t = ((c[0] - b[0]) * v[1] - (c[1] - b[1]) * v[0]) / (u[0] * v[1] - u[1] * v[0]), at = [b[0] + u[0] * t, b[1] + u[1] * t];
      if (far(at, raw[i]) < 9) p[i] = at; });
    const near = (i) => [-4, -3, -2, -1, 0, 1, 2, 3, 4].some((k) => corner[wrap(i + k)]), need = p.map((_, i) => 4 / 80 + (near(i) ? 0.06 : bend(p, i, 4, 0) / 4 / each)), cuts = corner.flatMap((c, i) => (c ? [i] : [])); // a control point every 80 units, and one for every `each` radians of turning
    const lay = (from, to, closed) => { // control points along p[from..to], as evenly as the need asks
      const sum = [0]; for (let i = from; i < to; i++) sum.push(sum.at(-1) + (need[wrap(i)] + need[wrap(i + 1)]) / 2);
      const m = Math.max(closed ? 6 : 1, Math.round(sum.at(-1))), on = Array.from({ length: closed ? m : m + 1 }, (_, k) => { const t = (k / m) * sum.at(-1); let j = 0; while (j < sum.length - 2 && sum[j + 1] < t) j++; return mix(p[wrap(from + j)], p[wrap(from + j + 1)], (t - sum[j]) / (sum[j + 1] - sum[j] || 1)); });
      return on.map((q, k) => { const a = on[closed ? (k + m - 1) % m : k - 1], b = on[closed ? (k + 1) % m : k + 1]; return a && b ? [q[0] + (q[0] - (a[0] + b[0]) / 2) / 4, q[1] + (q[1] - (a[1] + b[1]) / 2) / 4, 0] : [...q, 1]; }); // the curve runs inside its control points: put them out by as much
    };
    if (!cuts.length) return lay(0, n, true).flat();
    return cuts.flatMap((c, k) => { const e = k + 1 < cuts.length ? cuts[k + 1] : cuts[0] + n, a = p[c], b = p[wrap(e)];
      for (let i = c, straight = cuts.length > 1; ; i++) { if (i === e) return straight ? [...a, 1] : lay(c, e, false).slice(0, -1).flat(); if (Math.abs((b[0] - a[0]) * (p[wrap(i)][1] - a[1]) - (b[1] - a[1]) * (p[wrap(i)][0] - a[0])) > 2 * far(a, b)) straight = false; } });
  });
  return each < 2 && rings.flat().length > 3 * 390 ? outline(mask, each * 1.4) : rings; // the database takes 400 points a letter
}
/** A closed line with its points `step` apart. */
function evenly(l, step) {
  const D = [0]; l.forEach((q, i) => D.push(D[i] + far(q, l[(i + 1) % l.length]))); const N = Math.max(12, Math.round(D.at(-1) / step)); let j = 0;
  return Array.from({ length: N }, (_, i) => { const t = (i / N) * D.at(-1); while (D[j + 1] < t) j++; return mix(l[j], l[(j + 1) % l.length], (t - D[j]) / (D[j + 1] - D[j] || 1)); });
}
