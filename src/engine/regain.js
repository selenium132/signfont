// The first reading picks one rule for the whole sign, and a rule that suits the heavy strokes can miss a hairline: the bar
// of a t, the thin half of a W. Once the letters are known, so are the colours of the paint and of the board beside each
// one, and those say what else in its box is paint. What was missed is put back; what cannot be is reported (`lost`).
import { components } from './img.js';
import { judgeShape, isCJK } from './segment.js';
import { dist2, eyesOf } from './mend.js';
import { SKELETON, strokesOf } from './skeleton.js';

const PIECES = 'ij!?%:;="“”';

const med = (a) => { const s = Float32Array.from(a).sort(); return s.length ? s[s.length >> 1] : 0; };

/** Letters painted in two colours (a lit side and a shaded side): both, or null when there is only one. P: [reds, greens, blues]. */
export function twoInks(P, board) {
  const n = P[0].length, at = (k) => [P[0][k], P[1][k], P[2][k]], gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), step = Math.max(1, Math.floor(n / 4000)), mid = P.map(med); if (n < 60) return null;
  let A = mid, B = mid, far = -1; for (let k = 0; k < n; k += step * 7) { const d = gap(at(k), mid); if (d > far) { far = d; B = at(k); } }
  let part = 0; for (let r = 0; r < 8; r++) { const S = [[[], [], []], [[], [], []]]; for (let k = 0; k < n; k += step) { const c = at(k), s = S[gap(c, A) <= gap(c, B) ? 0 : 1]; for (let j = 0; j < 3; j++) s[j].push(c[j]); } part = S[1][0].length / (S[0][0].length + S[1][0].length); if (!part || part === 1) return null; A = S[0].map(med); B = S[1].map(med); }
  const least = Math.min(gap(A, board), gap(B, board)); // two paints, not one paint in sun and shade: the hue differs, and both are far from the board
  const hue = (c) => { const s = c[0] + c[1] + c[2] + 30; return c.map((v) => v / s); }, turn = gap(hue(A), hue(B));
  return part > 0.15 && part < 0.85 && turn > 0.09 && gap(A, B) > 0.3 * least && least > 40 ? (part > 0.5 ? [B, A] : [A, B]) : null;
}
/** Every letter's paint on the flattened photo: 0, or the letter's number + 1. */
function owners({ flat, letters, room = 0, shear = 0 }) {
  const W = flat.width, H = flat.height, own = new Uint8Array(W * H);
  letters.forEach(({ m }, i) => { for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.data[y * m.w + x]) { const Y = y + m.y0, X = Math.round(x + m.x0 - room + shear * (H - 1 - Y)); if (X >= 0 && X < W && Y >= 0 && Y < H) own[Y * W + X] = Math.min(255, i + 1); } });
  return own;
}
/** One letter with room round it. t: how much like paint each pixel is, from 0 (board) to 1, at most 1.4; -1 where it is neither. */
function look(scan, g, i, own, away) {
  const { flat, room = 0, shear = 0 } = scan, { m } = g, W = flat.width, H = flat.height, D = flat.data, p = Math.ceil(0.12 * m.h) + 3, w = m.w + 2 * p, h = m.h + 2 * p, n = w * h;
  const a = new Uint8Array(n), pos = new Int32Array(n).fill(-1), t = new Float32Array(n).fill(-1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const Y = y - p + m.y0, X = Math.round(x - p + m.x0 - room + shear * (H - 1 - Y)); if (X >= 0 && Y >= 0 && X < W && Y < H) pos[y * w + x] = Y * W + X; if (x >= p && y >= p && x < p + m.w && y < p + m.h && m.data[(y - p) * m.w + x - p]) a[y * w + x] = 1; }
  const inn = dist2(a.map((v) => 1 - v), w, h), deep = inn.reduce((q, v) => Math.max(q, v), 0) * 0.3, P = [[], [], []], B = [[], [], []];
  for (let k = 0; k < n; k++) if (a[k] && inn[k] >= deep && pos[k] >= 0) for (let c = 0; c < 3; c++) P[c].push(D[pos[k] * 4 + c]);
  const e = Math.round(0.4 * m.h), lo = (0.12 * m.h) ** 2, hi = e * e;
  for (let y = Math.max(0, m.y0 - e); y < Math.min(H, m.y0 + m.h + e); y += 2) for (let x = m.x0 - e; x < m.x0 + m.w + e; x += 2) { const X = Math.round(x - room + shear * (H - 1 - y)); if (X >= 0 && X < W && away[y * W + X] > lo && away[y * W + X] < hi) for (let c = 0; c < 3; c++) B[c].push(D[(y * W + X) * 4 + c]); }
  if (B[0].length < 30 || P[0].length < 20) return null;
  const board = B.map(med), inks = twoInks(P, board) || [P.map(med)], rays = inks.map((ink) => { const v = ink.map((q, c) => q - board[c]); return { v, q: v.reduce((s, x) => s + x * x, 0) || 1 }; }), q = Math.min(...rays.map((r) => r.q));
  const rate = (o) => { const d = [0, 1, 2].map((c) => D[o + c] - board[c]); let best = [0, 9]; for (const { v, q } of rays) { const u = (d[0] * v[0] + d[1] * v[1] + d[2] * v[2]) / q, off = d.reduce((s, x, c) => s + (x - u * v[c]) ** 2, 0) / q; if (off < best[1]) best = [u, off]; } return best; };
  for (let k = 0; k < n; k++) if (pos[k] >= 0) { const [u, off] = rate(pos[k] * 4); t[k] = off < 0.12 && u < 1.6 ? Math.min(1.4, u) : -1; }
  // how restless the board is: bare board that looks a third like paint makes the rest worth nothing
  let bare = 0, like = 0; const inBoard = []; for (let y = Math.max(0, m.y0 - e); y < Math.min(H, m.y0 + m.h + e); y += 3) for (let x = m.x0 - e; x < m.x0 + m.w + e; x += 3) { const X = Math.round(x - room + shear * (H - 1 - y)); if (X >= 0 && X < W && away[y * W + X] > lo && away[y * W + X] < hi) { bare++; const [u, off] = rate((y * W + X) * 4); inBoard.push(u); if (u > 0.33 && off < 0.12) like++; } }
  return { a, t, pos, w, h, p, span: Math.sqrt(q), inks: inks.length, noise: like / bare };
}
/** Paint in the letter's place that the letter does not have, as pieces: only where it is a line of its own, not a soft edge. */
function missed(g, i, v, own) {
  const { a, t, pos, w, h, p, noise } = v, { m } = g, n = w * h, d = dist2(a, w, h), rim = Math.max(1.6, 0.018 * m.h), low = Math.max(0.36, Math.min(0.6, 0.3 + 2 * noise)), c0 = (m.clipX ? m.clipX[0] : m.x0) - m.x0 + p - 1, c1 = (m.clipX ? m.clipX[1] : m.x0 + m.w) - m.x0 + p + 1;
  const on = new Uint8Array(n), far = new Uint8Array(n);
  for (let k = 0; k < n; k++) { const x = k % w; if (a[k] || x < c0 || x > c1 || pos[k] < 0 || (own[pos[k]] && own[pos[k]] !== i + 1) || t[k] < low) continue; on[k] = 1; if (d[k] > rim * rim) far[k] = 1; }
  const { lab, comps } = components(far, w, h), near = comps.map(() => 1e9), end = comps.map(() => 0), io = comps.map(() => [0, 0, 0, 0]);
  for (let k = 0; k < n; k++) if (lab[k]) { near[lab[k] - 1] = Math.min(near[lab[k] - 1], d[k]); end[lab[k] - 1] = Math.max(end[lab[k] - 1], d[k]); }
  // a stroke keeps its colour as it leaves the letter; a soft edge fades
  for (let k = 0; k < n; k++) if (lab[k]) { const j = lab[k] - 1, o = Math.sqrt(d[k]) > (Math.sqrt(near[j]) + Math.sqrt(end[j])) / 2 ? 2 : 0; io[j][o] += t[k]; io[j][o + 1]++; }
  const ok = comps.map((c, j) => c.area > 0.0025 * m.h * m.h && end[j] > (rim + 0.035 * m.h) ** 2 && io[j][3] > 0 && io[j][2] / io[j][3] > 0.8 * (io[j][0] / (io[j][1] || 1)) && Math.max(c.x1 - c.x0, c.y1 - c.y0) > 0.07 * m.h && near[j] < (rim + 0.07 * m.h) ** 2 && c.x0 > 0 && c.y0 > 0 && c.x1 < w && c.y1 < h);
  const seed = Uint8Array.from(lab, (l) => (l && ok[l - 1] ? 1 : 0)), grown = dist2(seed, w, h), add = new Uint8Array(n); let area = 0;
  for (let k = 0; k < n; k++) if (on[k] && grown[k] <= (rim + 1.5) ** 2) { add[k] = 1; area++; }
  return { add, area, low, seed, some: ok.some(Boolean) };
}
/** Soft edges the reading took for paint: pixels on a letter's rim that are more board than paint. Holes inside are left. */
function swollen(v, H) {
  const { a, t, w, h, noise } = v, n = w * h, cut = new Uint8Array(n); if (noise > 0.1) return { cut, area: 0 };
  const inn = dist2(a.map((q) => 1 - q), w, h), deep = (0.05 * H) ** 2; let front = [], area = 0;
  for (let k = 0; k < n; k++) if (a[k] && inn[k] <= 1) front.push(k);
  const soft = (k) => a[k] && !cut[k] && t[k] >= 0 && t[k] < 0.46 && inn[k] <= deep && body[k] <= wide;
  // only where the stroke is a thick one: a hairline is pale all the way through, and would be gone
  const body = dist2(Uint8Array.from(inn, (q) => (q > deep ? 1 : 0)), w, h), wide = (0.05 * H + 1.5) ** 2;
  front = front.filter(soft); for (const k of front) cut[k] = 1;
  while (front.length) { const next = []; for (const k of front) for (const d of [1, -1, w, -w]) if (soft(k + d)) { cut[k + d] = 1; next.push(k + d); } area += front.length; front = next; }
  return { cut, area };
}
const eyes = (a, w, h, H) => components(Uint8Array.from(a, (v) => (v ? 0 : 1)), w, h).comps.filter((c) => c.area > 0.003 * H * H).length - 1;

/** The letter with another set of pixels, unless that costs it an eye or its likeness. `to(k)`: the paint field's new value at pixel k, or undefined. */
function swap(scan, g, v, full, to, f2) {
  const { m } = g, { a, w, h, p } = v, W = scan.lay.w;
  if (eyes(full, w, h, m.h) > Math.max(eyesOf(g.ch), eyes(a, w, h, m.h)) || eyes(full, w, h, m.h) < Math.min(eyesOf(g.ch), eyes(a, w, h, m.h))) return null;
  let x0 = w, x1 = -1, y0 = h, y1 = -1; for (let k = 0; k < full.length; k++) if (full[k]) { const x = k % w, y = (k / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) return null;
  const mw = x1 - x0 + 1, mh = y1 - y0 + 1, data = new Float32Array(mw * mh); for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) data[y * mw + x] = full[(y + y0) * w + x + x0];
  const next = { ...m, x0: m.x0 + x0 - p, y0: m.y0 + y0 - p, w: mw, h: mh, data, n: undefined, seen: undefined, rel: (m.rel * mh) / m.h }; next.clipX = [Math.min(m.clipX[0], next.x0), Math.max(m.clipX[1], next.x0 + mw)];
  if (judgeShape(next, g.ch).own > judgeShape(m, g.ch).own + 0.02) return null;
  for (let k = 0; k < full.length; k++) { const q = to(k); if (q === undefined) continue; const X = (k % w) - p + m.x0, Y = ((k / w) | 0) - p + m.y0; if (X >= 0 && Y >= 0 && X < W && Y < scan.lay.h) f2[Y * W + X] = q; }
  return { ...g, m: next };
}
const each = (scan, only, job) => {
  const { flat, letters, field } = scan; if (!field || !letters.length) return scan;
  const own = owners(scan), away = dist2(own, flat.width, flat.height), W = scan.lay.w, f2 = Float32Array.from(field);
  const out = letters.map((g, i) => {
    if (isCJK(g.ch) || g.m.h < 24 || (only !== undefined && i !== only)) return g;
    const v = look(scan, g, i, own, away); if (!v || v.span < 25) return g;
    const lit = [], { m } = g; for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.data[y * m.w + x]) lit.push(field[(y + m.y0) * W + x + m.x0]);
    return job(g, i, v, own, med(lit), f2) || g;
  });
  return { ...scan, letters: out, field: f2 };
};
/** Puts missed strokes back and takes soft edges off, in every letter or in letter `only`. */
export function regain(scan, only) {
  const more = each(scan, only, (g, i, v, own, top, f2) => {
    const { add, area, low, some } = missed(g, i, v, own), { a, t, w, h } = v, ink = a.reduce((s, q) => s + q, 0); if (!some) return null; const lost = { ...g, lost: area / ink }; if (area > 0.6 * ink) return lost;
    const reach = dist2(add, w, h), n = swap(scan, g, v, a.map((q, k) => q | add[k]), (k) => (add[k] ? top * Math.max(0.08, Math.min(1, (t[k] - low) / 0.4)) : !a[k] && reach[k] <= 6 ? top * Math.max(-1, Math.min(-0.03, (t[k] - low) / 0.4)) : undefined), f2);
    return n ? { ...n, regained: area / ink, lost: 0 } : lost;
  });
  return each(more, only, (g, i, v, own, top, f2) => {
    const { cut, area } = swollen(v, g.m.h), { a, t } = v, ink = a.reduce((s, q) => s + q, 0); if (area < 0.08 * ink || area > 0.4 * ink) return null;
    return swap(more, g, v, a.map((q, k) => (q && !cut[k] ? 1 : 0)), (k) => (cut[k] ? -top * Math.max(0.05, (0.46 - t[k]) / 0.5) : undefined), f2);
  });
}

/**
 * A box can hold more than its letter: a piece of the word above, a splinter of the next letter, a nail. A piece that lies
 * clear of the rest goes, whatever a person says about the letter later. The board keeps it: it belongs to something else.
 */
export function shed(scan, only) {
  const { letters, field, lay } = scan; if (!field) return scan;
  return { ...scan, letters: letters.map((g, i) => {
    const { m } = g; if (isCJK(g.ch) || PIECES.includes(g.ch) || m.h < 12 || (only !== undefined && i !== only)) return g;
    const a = Uint8Array.from(m.data, (v) => (v ? 1 : 0)), { lab, comps } = components(a, m.w, m.h); if (comps.length < 2) return g;
    const ink = comps.reduce((s, c) => s + c.area, 0), rows = letters.filter((q, k) => k !== i && q.m.r === m.r && !PIECES.includes(q.ch)).map((q) => q.m.y0), top = rows.length > 2 ? med(rows) - m.y0 : -1e9;
    // the rows of the box that hold paint, in bands
    const band = new Int32Array(m.h), size = [0]; for (let y = 0, on = false; y < m.h; y++) { let n = 0; for (let x = 0; x < m.w; x++) n += a[y * m.w + x]; if (n && !on) size.push(0); on = n > 0; band[y] = on ? size.length - 1 : 0; size[band[y]] += n; }
    const main = size.indexOf(Math.max(...size)), was = judgeShape(m, g.ch).own;
    const cut = (drop) => {
      let x0 = m.w, x1 = -1, y0 = m.h, y1 = -1; const full = new Float32Array(m.w * m.h); for (let k = 0; k < full.length; k++) if (a[k] && !drop(k)) { full[k] = 1; const x = k % m.w, y = (k / m.w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const w = x1 - x0 + 1, h = y1 - y0 + 1, data = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data[y * w + x] = full[(y + y0) * m.w + x + x0];
      return { ...m, x0: m.x0 + x0, y0: m.y0 + y0, w, h, data, n: undefined, seen: undefined, rel: (m.rel * h) / m.h };
    };
    const try1 = (drop, share, slack) => { const n = cut(drop); if (1 - n.data.reduce((s, v) => s + v, 0) / ink > share || n.h < 0.4 * m.h) return null; return judgeShape(n, g.ch).own <= was + slack ? n : null; };
    let n = null;
    if (size.length > 2) n = try1((k) => band[(k / m.w) | 0] !== main, 0.4, 0) || (top > 0 && try1((k) => { const b = band[(k / m.w) | 0]; return b < main && ((k / m.w) | 0) < top; }, 0.4, 0.05));
    if (!n) { const small = comps.map((c) => c.area < 0.015 * ink || (c.area < 0.12 * ink && (c.x1 <= 0.08 * m.w || c.x0 >= 0.92 * m.w || c.y1 <= 0.08 * m.h || c.y0 >= 0.92 * m.h))); if (small.some(Boolean)) n = try1((k) => small[lab[k] - 1], 0.15, 0.005); }
    return n ? { ...g, m: n, shed: true } : g;
  }) };
}

const ENV = { W: 0.52, A: 1.45, D: 0.37 };
/** The middle line of each stroke a letter should have, as points in its own box (0..1, y down). */
const LINES = {};
function linesOf(ch) {
  if (LINES[ch]) return LINES[ch];
  const out = []; for (const s of strokesOf(ch)) for (let i = 1; i < s.length; i++) { const [x0, y0] = s[i - 1].pt.map((f) => f(ENV)), [x1, y1] = s[i].pt.map((f) => f(ENV)), op = s[i].op, l = []; for (let q = 0; q <= 12; q++) { const u = q / 12, c = (u * Math.PI) / 2; l.push(op === 'h' ? [x0 + (x1 - x0) * Math.sin(c), y1 + (y0 - y1) * Math.cos(c)] : op === 'v' ? [x1 + (x0 - x1) * Math.cos(c), y0 + (y1 - y0) * Math.sin(c)] : [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u]); } out.push(l); }
  const P = out.flat(), X0 = Math.min(...P.map((p) => p[0])), X1 = Math.max(...P.map((p) => p[0])), Y0 = Math.min(...P.map((p) => p[1])), Y1 = Math.max(...P.map((p) => p[1]));
  return (LINES[ch] = out.map((l) => l.map(([x, y]) => [(x - X0) / (X1 - X0 || 1), (Y1 - y) / (Y1 - Y0 || 1)])));
}
/** How much of its worst stroke a letter lacks, 0..1: the bar of an H, the arm of an E. For t and f, 1 when no bar sticks out of the stem. */
export function lacks(g) {
  const { m, ch } = g; if (!SKELETON[ch] || !/[A-Za-z0-9]/.test(ch) || !SKELETON[ch].r || m.h < 16) return 0;
  const a = Uint8Array.from(m.data, (v) => (v ? 1 : 0)), d = dist2(a, m.w, m.h), inn = dist2(a.map((v) => 1 - v), m.w, m.h), half = Math.sqrt(inn.reduce((q, v) => Math.max(q, v), 0)), far = 0.09 * m.h;
  if (/[tf]/.test(ch)) { const wide = []; for (let y = 0; y < m.h; y++) { let x0 = m.w, x1 = -1; for (let x = 0; x < m.w; x++) if (a[y * m.w + x]) { x0 = Math.min(x0, x); x1 = x; } if (x1 >= 0) wide.push(x1 - x0 + 1); } const mid = wide.slice(Math.round(0.12 * m.h), Math.round(0.75 * m.h)); return Math.max(...mid) < 1.35 * med(mid) ? 1 : 0; }
  let worst = 0; const pad = Math.min(half, 0.2 * m.w), pv = Math.min(half, 0.2 * m.h);
  for (const l of linesOf(ch)) { const p = l.slice(2, -2).map(([x, y]) => [pad + x * (m.w - 1 - 2 * pad), pv + y * (m.h - 1 - 2 * pv)]); if (Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 0.12 * m.h) continue; worst = Math.max(worst, p.filter(([x, y]) => d[Math.round(y) * m.w + Math.round(x)] > far * far).length / p.length); }
  return worst;
}
