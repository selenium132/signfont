// Finding the board in the photo and flattening it.
import { shrink, components, otsu } from './img.js';

/** 3x3 homography taking the four `from` points to the four `to` points. */
export function homography(from, to) {
  const M = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = from[i], [u, v] = to[i];
    M.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    M.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    if (Math.abs(M[c][c]) < 1e-12) return null;
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const k = M[r][c] / M[c][c];
      for (let j = c; j < 9; j++) M[r][j] -= k * M[c][j];
    }
  }
  return [...M.map((r, i) => r[8] / r[i]), 1];
}
export const project = (H, x, y) => {
  const d = H[6] * x + H[7] * y + H[8];
  return [(H[0] * x + H[1] * y + H[2]) / d, (H[3] * x + H[4] * y + H[5]) / d];
};

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Flatten the quad (TL,TR,BR,BL). The longer of each pair of opposite sides sets the size. */
export function flatten(img, quad, maxW = 1000) {
  let w = Math.max(dist(quad[0], quad[1]), dist(quad[3], quad[2]));
  let h = Math.max(dist(quad[0], quad[3]), dist(quad[1], quad[2]));
  // foreshortening: a board turned away from the camera looks narrower than it is
  const lr = dist(quad[0], quad[3]) / dist(quad[1], quad[2]);
  const tb = dist(quad[0], quad[1]) / dist(quad[3], quad[2]);
  w *= 1 + 0.6 * Math.abs(Math.log(lr));
  h *= 1 + 0.6 * Math.abs(Math.log(tb));
  const s = Math.min(1.6, maxW / Math.max(w, h));
  w = Math.max(24, Math.round(w * s));
  h = Math.max(24, Math.round(h * s));
  const H = homography([[0, 0], [w, 0], [w, h], [0, h]], quad);
  const out = new Uint8ClampedArray(w * h * 4);
  const W = img.width, Hh = img.height, D = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let [u, v] = project(H, x + 0.5, y + 0.5);
    u = Math.min(W - 1.001, Math.max(0, u - 0.5));
    v = Math.min(Hh - 1.001, Math.max(0, v - 0.5));
    const x0 = u | 0, y0 = v | 0, fx = u - x0, fy = v - y0;
    const a = (y0 * W + x0) * 4, b = a + 4, c = a + W * 4, d = c + 4, o = (y * w + x) * 4;
    for (let k = 0; k < 3; k++) {
      out[o + k] = (D[a + k] * (1 - fx) + D[b + k] * fx) * (1 - fy) + (D[c + k] * (1 - fx) + D[d + k] * fx) * fy;
    }
    out[o + 3] = 255;
  }
  return { width: w, height: h, data: out, H };
}

/**
 * Guess the board. Pixels are grouped into a few colours; every connected patch is a candidate, its
 * hull is reduced to four corners, and patches that fill their own quad and sit mid-photo win.
 * Returns the best few, best first, then the whole frame: only reading them tells which is the sign.
 */
export function findBoards(img, keep = 6) {
  const s = shrink(img, 260), { width: w, height: h, data } = s;
  const k = img.width / w, n = w * h, all = [];
  const layers = [];
  for (const [K, light] of [[3, 0.7], [4, 0.7], [6, 0.7], [3, 0.2], [5, 0.2]]) {
    const lab = kmeans(data, n, K, 9, light);
    for (let c = 0; c < K; c++) layers.push(open(lab.map((v) => (v === c ? 1 : 0)), w, h));
  }
  // a painted board against a grey wall: colour strength relative to brightness, so a shadow across it does not cut it
  const sat = new Float32Array(n);
  for (let i = 0; i < n; i++) { const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2], hi = Math.max(r, g, b); sat[i] = (hi - Math.min(r, g, b)) / (hi + 25); }
  const cutAt = otsu(sat).t;
  layers.push(close(Uint8Array.from(sat, (v) => (v > cutAt ? 1 : 0)), w, h), close(Uint8Array.from(sat, (v) => (v > cutAt ? 0 : 1)), w, h));
  for (const m of layers) {
    {
      const { lab: L, comps } = components(m, w, h);
      for (const p of comps) {
        if ((p.x1 - p.x0) * (p.y1 - p.y0) < 0.03 * n || p.area < 0.012 * n) continue;
        const pts = [];
        for (let y = p.y0; y < p.y1; y++) {
          let a = -1, b = -1;
          for (let x = p.x0; x < p.x1; x++) if (L[y * w + x] === p.id) { if (a < 0) a = x; b = x; }
          if (a >= 0) pts.push([a, y], [b + 1, y], [a, y + 1], [b + 1, y + 1]);
        }
        const hull = convexHull(pts), q = hullToQuad(hull);
        if (!q) continue;
        const qa = Math.abs(area(q)), ha = Math.abs(area(hull)), fit = ha / qa, fill = p.area / ha;
        const cx = q.reduce((t, v) => t + v[0], 0) / 4 / w - 0.5, cy = q.reduce((t, v) => t + v[1], 0) / 4 / h - 0.5;
        const edge = q.filter(([x, y]) => x < 2 || y < 2 || x > w - 3 || y > h - 3).length;
        if (fit < 0.8 || fill < 0.25 || edge >= 3) continue;
        all.push({ q, score: fit * fit * Math.sqrt(fill) * Math.pow(qa / n, 0.35) * (1 - Math.hypot(cx, cy)) * (1 - 0.18 * edge) });
      }
    }
  }
  const out = [], off = (a, b) => Math.max(...a.map((p, i) => dist(p, b[i])));
  for (const c of all.sort((a, b) => b.score - a.score)) if (out.length < keep && out.every((o) => off(o.q, c.q) > 0.035 * w)) out.push(c);
  // pull in slightly so the frame edge stays out
  const boards = out.map(({ q, score }) => {
    const cx = q.reduce((t, v) => t + v[0], 0) / 4, cy = q.reduce((t, v) => t + v[1], 0) / 4;
    return { quad: q.map(([x, y]) => [(cx + (x - cx) * 0.985) * k, (cy + (y - cy) * 0.97) * k]), found: true, score };
  });
  return [...boards, { quad: [[0, 0], [img.width, 0], [img.width, img.height], [0, img.height]], found: false, score: 0.2 }];
}
export const findBoard = (img) => findBoards(img)[0];

function close(m, w, h) { // bridges thin lettering and rules
  const inv = (a) => a.map((v) => 1 - v);
  return open(inv(open(inv(m), w, h)), w, h);
}
function open(m, w, h) {
  const e = new Uint8Array(m.length), d = new Uint8Array(m.length);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const o = y * w + x;
    e[o] = m[o] & m[o - 1] & m[o + 1] & m[o - w] & m[o + w];
  }
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const o = y * w + x;
    d[o] = e[o] | e[o - 1] | e[o + 1] | e[o - w] | e[o + w];
  }
  return d;
}

export function kmeans(data, n, K, iters = 9, light = 0.7) {
  // brightness counts less than colour, so a shadow does not split a board in two
  const f = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    f[i * 3] = (0.3 * r + 0.59 * g + 0.11 * b) * light;
    f[i * 3 + 1] = (r - g) * 1.2;
    f[i * 3 + 2] = (0.5 * (r + g) - b) * 0.9;
  }
  const C = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  C.push(Array.from(f.subarray(0, 3)));
  while (C.length < K) {
    let far = -1, pick = null;
    for (let t = 0; t < 400; t++) {
      const i = (rnd() * n) | 0;
      let d = Infinity;
      for (const c of C) d = Math.min(d, (f[i * 3] - c[0]) ** 2 + (f[i * 3 + 1] - c[1]) ** 2 + (f[i * 3 + 2] - c[2]) ** 2);
      if (d > far) { far = d; pick = i; }
    }
    C.push(Array.from(f.subarray(pick * 3, pick * 3 + 3)));
  }
  const lab = new Uint8Array(n);
  for (let it = 0; it < iters; it++) {
    const S = C.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < n; i++) {
      let bd = Infinity, b = 0;
      for (let c = 0; c < K; c++) {
        const d = (f[i * 3] - C[c][0]) ** 2 + (f[i * 3 + 1] - C[c][1]) ** 2 + (f[i * 3 + 2] - C[c][2]) ** 2;
        if (d < bd) { bd = d; b = c; }
      }
      lab[i] = b;
      const q = S[b];
      q[0] += f[i * 3]; q[1] += f[i * 3 + 1]; q[2] += f[i * 3 + 2]; q[3]++;
    }
    S.forEach((q, c) => { if (q[3]) C[c] = [q[0] / q[3], q[1] / q[3], q[2] / q[3]]; });
  }
  return lab;
}

const area = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;

function convexHull(pts) {
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (P) => {
    const r = [];
    for (const p of P) {
      while (r.length > 1 && cr(r[r.length - 2], r[r.length - 1], p) <= 0) r.pop();
      r.push(p);
    }
    r.pop();
    return r;
  };
  return [...half(pts), ...half([...pts].reverse())];
}

/** Drop hull edges one at a time, always the one whose removal adds least area, until four remain. */
function hullToQuad(hull) {
  let P = hull.map((p) => [...p]);
  if (P.length < 4) return null;
  while (P.length > 4) {
    let best = Infinity, bi = -1, bp = null;
    const n = P.length;
    for (let i = 0; i < n; i++) {
      const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n], d = P[(i + 2) % n];
      const x = lineHit(a, b, d, c);
      if (!x) continue;
      const extra = Math.abs(area([b, x, c]));
      if (extra < best) { best = extra; bi = i; bp = x; }
    }
    if (bi < 0) return null;
    const j = (bi + 1) % n;
    P[bi] = bp;
    P.splice(j, 1);
  }
  // order TL,TR,BR,BL
  const cx = P.reduce((s, p) => s + p[0], 0) / 4, cy = P.reduce((s, p) => s + p[1], 0) / 4;
  P.sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
  let s = 0;
  for (let i = 1; i < 4; i++) if (P[i][0] + P[i][1] < P[s][0] + P[s][1]) s = i;
  return [0, 1, 2, 3].map((i) => P[(s + i) % 4]);
}
/** Where ray a->b (past b) meets ray d->c (past c). */
function lineHit(a, b, d, c) {
  const rx = b[0] - a[0], ry = b[1] - a[1], sx = c[0] - d[0], sy = c[1] - d[1];
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((d[0] - a[0]) * sy - (d[1] - a[1]) * sx) / den;
  const u = ((d[0] - a[0]) * ry - (d[1] - a[1]) * rx) / den;
  if (t < 1 - 1e-9 || u < 1 - 1e-9) return null;
  return [a[0] + rx * t, a[1] + ry * t];
}
