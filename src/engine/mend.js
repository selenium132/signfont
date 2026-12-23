// A tube, its shadow, a cable or a scratch across a painted letter cuts it into strips. A gap that belongs to the
// letter (a stencil's bridge, the space between the arms of an E) shows the board. A cut shows something else: glass,
// wire, a grey shadow on the paint. So thin gaps are closed only where the board's own colour is not seen in them.
import { components } from './img.js';
import { judgeShape, isCJK } from './segment.js';

const med = (a) => { const s = Float32Array.from(a).sort(); return s.length ? s[s.length >> 1] : 0; };
export const eyesOf = (ch) => (/[B8&%g]/.test(ch) ? 2 : /[ADOPQR0469abdeopq@]/.test(ch) ? 1 : 0);

/** Squared distance from every pixel to the nearest one that is set (exact, two passes). */
export function dist2(a, w, h) {
  const g = new Float32Array(w * h), out = new Float32Array(w * h), far = w + h;
  for (let x = 0; x < w; x++) { let d = far; for (let y = 0; y < h; y++) { d = a[y * w + x] ? 0 : d + 1; g[y * w + x] = d; } d = far; for (let y = h - 1; y >= 0; y--) { d = a[y * w + x] ? 0 : d + 1; if (d < g[y * w + x]) g[y * w + x] = d; } }
  const v = new Int32Array(w), z = new Float64Array(w + 1);
  for (let y = 0; y < h; y++) {
    const f = (x) => g[y * w + x] ** 2; let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < w; q++) { let s; do { const p = v[k]; s = (f(q) + q * q - f(p) - p * p) / (2 * (q - p)); } while (s <= z[k] && --k >= 0); k++; v[k] = q; z[k] = s; z[k + 1] = Infinity; }
    for (let q = 0, j = 0; q < w; q++) { while (z[j + 1] < q) j++; out[y * w + q] = (q - v[j]) ** 2 + f(v[j]); }
  }
  return out;
}
/** What closing with a disc of radius r adds to the shape: its gaps narrower than 2r. */
function gaps(a, w, h, r) {
  const d = dist2(a, w, h), out = dist2(Uint8Array.from(d, (v) => (v > r * r ? 1 : 0)), w, h);
  return Uint8Array.from(a, (v, i) => (!v && out[i] > r * r ? 1 : 0));
}
const pad = (m, p) => { const w = m.w + 2 * p, h = m.h + 2 * p, a = new Uint8Array(w * h); for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.data[y * m.w + x]) a[(y + p) * w + x + p] = 1; return { a, w, h }; };
const sum = (a) => { let n = 0; for (const v of a) n += v ? 1 : 0; return n; };
const flip = (a) => Uint8Array.from(a, (v) => (v ? 0 : 1));

/** Closes the cuts in every letter, or in letter `only`. -> a new scan; letters it changed carry `mended`, the share of paint put back. */
export function mend(scan, only) {
  const { flat, letters, field, lay, room = 0, shear = 0 } = scan; if (!field || !letters.length) return scan;
  const W = flat.width, H = flat.height, D = flat.data, F = lay.w, own = new Uint8Array(W * H), to = (x, y) => Math.round(x - room + shear * (H - 1 - y));
  for (const { m } of letters) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.data[y * m.w + x]) { const X = to(x + m.x0, y + m.y0), Y = y + m.y0; if (X >= 0 && X < W && Y < H) own[Y * W + X] = 1; }
  const away = dist2(own, W, H); let f2 = null;
  const out = letters.map((g, i) => {
    const { m } = g; if (isCJK(g.ch) || m.h < 24 || (only !== undefined && i !== only)) return g;
    const p = Math.ceil(0.1 * m.h) + 2, { a, w, h } = pad(m, p), at = (i) => { const Y = ((i / w) | 0) - p + m.y0, X = to((i % w) - p + m.x0, Y); return X < 0 || Y < 0 || X >= W || Y >= H ? -1 : (Y * W + X) * 4; };
    // the colours of this letter's paint and of the board round it
    const inn = dist2(flip(a), w, h), deep = inn.reduce((q, v) => Math.max(q, v), 0) * 0.25, P = [[], [], []], B = [[], [], []];
    for (let i = 0; i < w * h; i++) if (a[i] && inn[i] >= deep) { const o = at(i); if (o >= 0) for (let k = 0; k < 3; k++) P[k].push(D[o + k]); }
    const e = Math.round(0.4 * m.h), lo = (0.1 * m.h) ** 2, hi = e * e;
    for (let y = Math.max(0, m.y0 - e); y < Math.min(H, m.y0 + m.h + e); y += 2) for (let x = m.x0 - e; x < m.x0 + m.w + e; x += 2) { const X = to(x, y), q = y * W + X; if (X >= 0 && X < W && away[q] > lo && away[q] < hi) for (let k = 0; k < 3; k++) B[k].push(D[q * 4 + k]); }
    if (B[0].length < 30 || P[0].length < 30) return g;
    const ink = P.map(med), board = B.map(med), span = Math.hypot(...ink.map((v, k) => v - board[k])) || 1, bb = board.reduce((s, v) => s + v * v, 0) || 1;
    // how far from the board, in shade or in sun
    const bare = (o) => { const c = [D[o], D[o + 1], D[o + 2]], s = Math.min(1.25, Math.max(0.45, c.reduce((q, v, k) => q + v * board[k], 0) / bb)); return Math.hypot(...c.map((v, k) => v - s * board[k])) / span < 0.3; };
    const full = a.slice(), gap = gaps(a, w, h, Math.max(1.5, 0.045 * m.h)), hair = gaps(a, w, h, Math.max(1, 0.012 * m.h));
    for (let i = 0; i < w * h; i++) if (gap[i]) { const o = at(i); if (hair[i] || (o >= 0 && !bare(o))) full[i] = 1; }
    // holes that are not the letter's eyes
    const air = components(flip(full), w, h), sea = air.lab[0], eyes = air.comps.filter((c) => c.id !== sea).sort((x, y) => y.area - x.area).slice(0, eyesOf(g.ch)).map((c) => c.id), small = air.comps.map(() => 0);
    for (let i = 0; i < w * h; i++) if (air.lab[i] && air.lab[i] !== sea) { const o = at(i); if (o >= 0 && bare(o)) small[air.lab[i] - 1]++; }
    for (let i = 0; i < w * h; i++) { const l = air.lab[i]; if (!l || l === sea || eyes.includes(l)) continue; const c = air.comps[l - 1]; if (c.area < 0.0004 * m.h * m.h || (c.area < 0.02 * m.h * m.h && small[l - 1] < 0.5 * c.area)) full[i] = 1; }
    const before = sum(a), add = sum(full) - before; if (!add) return g;
    // never at the price of the letter: its eyes stay open and it reads at least as well as before
    const eye = (q) => components(flip(q), w, h).comps.filter((c) => c.area > 0.004 * m.h * m.h).length - 1;
    if (eye(full) < Math.min(eye(a), eyesOf(g.ch))) return g;
    const data = new Float32Array(m.w * m.h); for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) data[y * m.w + x] = full[(y + p) * w + x + p];
    const n = { ...m, data, n: undefined, seen: undefined }; if (judgeShape(n, g.ch).own > judgeShape(m, g.ch).own + 0.03) return g;
    // the outline is drawn from the field, so it has to say paint there too
    f2 ||= Float32Array.from(field); const lit = []; for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.data[y * m.w + x]) lit.push(field[(y + m.y0) * F + x + m.x0]); const v = med(lit);
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (data[y * m.w + x] && !m.data[y * m.w + x]) f2[(y + m.y0) * F + x + m.x0] = v;
    return { ...g, m: n, mended: add / before };
  });
  return f2 ? { ...scan, letters: out, field: f2 } : scan;
}

/**
 * Letters that lean into each other (VA, LT) were parted by an upright cut, so each may hold a splinter of the other.
 * A loose piece that sits on the cut and carries on across it goes back to the letter it came from.
 */
export function handBack(letters) {
  const L = letters.map((g) => ({ ...g, m: { ...g.m } }));
  const move = (from, to) => {
    const a = from.m, b = to.m, left = a.x0 > b.x0, edge = left ? 0 : a.w - 1; // the side of `from` that lies on the cut
    const { lab, comps } = components(Uint8Array.from(a.data, (v) => (v ? 1 : 0)), a.w, a.h);
    const ink = comps.reduce((s, c) => s + c.area, 0), take = new Set();
    for (let y = 0; y < a.h; y++) { const l = lab[y * a.w + edge]; if (!l || comps[l - 1].area > 0.3 * ink) continue; const Y = y + a.y0 - b.y0; if (Y >= 0 && Y < b.h) for (let d = 0; d < 3; d++) { const X = left ? b.w - 1 - d : d; if (b.data[Y * b.w + X]) take.add(l); } }
    if (!take.size) return;
    const px = []; let x0 = a.w, x1 = -1, y0 = a.h, y1 = -1; const data = new Float32Array(a.w * a.h);
    for (let y = 0; y < a.h; y++) for (let q = 0; q < a.w; q++) { const l = lab[y * a.w + q]; if (!l) continue; if (take.has(l)) px.push(q + a.x0, y + a.y0); else { data[y * a.w + q] = 1; x0 = Math.min(x0, q); x1 = Math.max(x1, q); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
    if (x1 < 0) return;
    const w = x1 - x0 + 1, h = y1 - y0 + 1, own = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let q = 0; q < w; q++) own[y * w + q] = data[(y + y0) * a.w + q + x0];
    let X0 = b.x0, X1 = b.x0 + b.w, Y0 = b.y0, Y1 = b.y0 + b.h; for (let i = 0; i < px.length; i += 2) { X0 = Math.min(X0, px[i]); X1 = Math.max(X1, px[i] + 1); Y0 = Math.min(Y0, px[i + 1]); Y1 = Math.max(Y1, px[i + 1] + 1); }
    const W = X1 - X0, H = Y1 - Y0, all = new Float32Array(W * H); for (let y = 0; y < b.h; y++) all.set(b.data.subarray(y * b.w, (y + 1) * b.w), (y + b.y0 - Y0) * W + b.x0 - X0);
    for (let i = 0; i < px.length; i += 2) all[(px[i + 1] - Y0) * W + px[i] - X0] = 1;
    from.m = { ...a, x0: a.x0 + x0, y0: a.y0 + y0, w, h, data: own, clipX: [a.x0 + x0 - 1, a.x0 + x1 + 2] }; to.m = { ...b, x0: X0, y0: Y0, w: W, h: H, data: all, clipX: [X0 - 1, X1 + 1] };
  };
  for (let i = 1; i < L.length; i++) { const a = L[i - 1], b = L[i]; if (a.m.r !== b.m.r || Math.abs(b.m.x0 - a.m.x0 - a.m.w) > 2) continue; move(b, a); move(a, b); }
  return L;
}

/** How cut up a letter is: thin gaps running through it, as a share of its paint, and the share of paint in loose pieces. */
export function cuts(g) {
  const { m } = g, { a, w, h } = pad(m, Math.ceil(0.1 * m.h) + 2), ink = sum(a), c = components(a, w, h).comps.map((q) => q.area);
  return { gap: sum(gaps(a, w, h, 0.03 * m.h)) / ink, loose: 1 - c.reduce((q, v) => Math.max(q, v), 0) / ink };
}
/** Indexes of the letters still in strips after mending. On a stencil most letters are in pieces, and then that says nothing. */
export function broken(scan) {
  const L = handBack(scan.letters), c = L.map((g) => (isCJK(g.ch) || g.m.h < 24 ? null : cuts(g))), whole = (g) => /[A-Zac-hk-z0-9&]/.test(g.ch);
  const loose = L.map((g, i) => !!c[i] && whole(g) && c[i].loose > 0.15), stencil = loose.filter(Boolean).length > 0.4 * L.length && L.length > 2;
  return L.map((_, i) => i).filter((i) => c[i] && (c[i].gap > 0.055 || (loose[i] && !stencil)));
}
