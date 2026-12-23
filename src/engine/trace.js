// Soft mask -> smooth outlines made of lines and quadratic curves (what TrueType stores).

/** Marching squares at level 0.5 with linear interpolation. Returns closed loops of [x,y] in mask pixels. */
export function contours(m) {
  const W = m.w + 2, H = m.h + 2;
  const f = (x, y) => (x < 1 || y < 1 || x > m.w || y > m.h ? 0 : m.data[(y - 1) * m.w + x - 1]) - 0.5;
  const next = new Map(); // edge id -> [edge id, point]
  const hx = (x, y) => (y * W + x) * 2, vx = (x, y) => (y * W + x) * 2 + 1;
  const P = new Map();
  const cut = (a, b) => a / (a - b);
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
    const a = f(x, y), b = f(x + 1, y), c = f(x + 1, y + 1), d = f(x, y + 1);
    const k = (a > 0) | ((b > 0) << 1) | ((c > 0) << 2) | ((d > 0) << 3);
    if (k === 0 || k === 15) continue;
    const T = hx(x, y), R = vx(x + 1, y), B = hx(x, y + 1), L = vx(x, y);
    if ((a > 0) !== (b > 0)) P.set(T, [x + cut(a, b), y]);
    if ((b > 0) !== (c > 0)) P.set(R, [x + 1, y + cut(b, c)]);
    if ((d > 0) !== (c > 0)) P.set(B, [x + cut(d, c), y + 1]);
    if ((a > 0) !== (d > 0)) P.set(L, [x, y + cut(a, d)]);
    // inside kept on the left-hand side of travel
    const go = (from, to) => next.set(from, to);
    switch (k) {
      case 1: go(T, L); break; case 2: go(R, T); break; case 3: go(R, L); break;
      case 4: go(B, R); break; case 6: go(B, T); break; case 7: go(B, L); break;
      case 8: go(L, B); break; case 9: go(T, B); break; case 11: go(R, B); break;
      case 12: go(L, R); break; case 13: go(T, R); break; case 14: go(L, T); break;
      case 5: if (a + b + c + d > 0) { go(T, R); go(B, L); } else { go(T, L); go(B, R); } break;
      case 10: if (a + b + c + d > 0) { go(L, T); go(R, B); } else { go(R, T); go(L, B); } break;
    }
  }
  const loops = [];
  while (next.size) {
    const start = next.keys().next().value;
    let e = start;
    const loop = [];
    while (next.has(e)) {
      const p = P.get(e);
      loop.push([p[0] - 0.5, p[1] - 0.5]);
      const n = next.get(e);
      next.delete(e);
      e = n;
    }
    if (loop.length > 5) loops.push(loop);
  }
  return loops;
}

export const loopArea = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };

/** Resample a loop to even spacing. */
function even(loop, step) {
  const n = loop.length, D = [0];
  for (let i = 0; i < n; i++) D.push(D[i] + Math.hypot(loop[(i + 1) % n][0] - loop[i][0], loop[(i + 1) % n][1] - loop[i][1]));
  const total = D[n], N = Math.max(8, Math.round(total / step)), out = [];
  for (let i = 0, j = 0; i < N; i++) {
    const t = (i / N) * total;
    while (D[j + 1] < t) j++;
    const k = (t - D[j]) / (D[j + 1] - D[j] || 1), a = loop[j], b = loop[(j + 1) % n];
    out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
  }
  return out;
}

/**
 * Fit one loop. Corners are found first; the curve between two corners is fitted on its own, and the
 * corner itself is rebuilt where the two sides would meet, because blurring rounds real corners off.
 * Returns [{x,y}, {cx,cy,x,y} | {x,y} ...]: first item is the start point.
 */
export function fitLoop(loop, H, { tol = 0.0045, sharp = 0.05, soft = 0.016 } = {}) {
  const step = Math.max(0.6, H * 0.006);
  const p = even(loop, step), n = p.length;
  const at = (i) => p[((i % n) + n) % n];
  const k = Math.max(3, Math.round((sharp * H) / step));
  const turn = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = at(i - k), b = at(i), c = at(i + k);
    const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1];
    turn[i] = Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy));
  }
  const corners = [];
  for (let i = 0; i < n; i++) {
    if (turn[i] < 0.75) continue;
    let top = true;
    for (let j = -k; j <= k && top; j++) if (j && (turn[(i + j + n) % n] > turn[i] || (turn[(i + j + n) % n] === turn[i] && j < 0))) top = false;
    if (!top) continue;
    // a true corner turns within a short run; a tight round end keeps turning outside it
    const kk = Math.max(2, Math.round(k * 0.45));
    const a = at(i - 2 * kk), b = at(i - kk), c = at(i + kk), d = at(i + 2 * kk);
    const dir = (q, r) => Math.atan2(r[1] - q[1], r[0] - q[0]);
    let near = Math.abs(dir(c, d) - dir(a, b));
    if (near > Math.PI) near = 2 * Math.PI - near;
    if (near > 0.7) corners.push(i);
  }
  const T = tol * H;
  // One corner alone (a drop shape) gives a run that starts and ends on the same point; every measure
  // against its chord is then zero and the loop would vanish. Add the far side as a second, smooth break.
  if (corners.length === 1) {
    const c = p[corners[0]];
    let far = 0, fi = 0;
    for (let i = 0; i < n; i++) { const d = Math.hypot(p[i][0] - c[0], p[i][1] - c[1]); if (d > far) { far = d; fi = i; } }
    corners.push(fi); corners.sort((a, b) => a - b);
  }
  if (!corners.length) {
    // smooth loop: split at the four extremes so curves start on horizontal and vertical tangents
    const ex = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      if (p[i][0] < p[ex[0]][0]) ex[0] = i; if (p[i][1] < p[ex[1]][1]) ex[1] = i;
      if (p[i][0] > p[ex[2]][0]) ex[2] = i; if (p[i][1] > p[ex[3]][1]) ex[3] = i;
    }
    const cuts = [...new Set(ex)].sort((a, b) => a - b);
    const out = [{ x: p[cuts[0]][0], y: p[cuts[0]][1] }];
    cuts.forEach((c, i) => {
      const e = i + 1 < cuts.length ? cuts[i + 1] : cuts[0] + n;
      const run = [];
      for (let j = c; j <= e; j++) run.push(at(j));
      out.push(...fitRun(run, T, tangent(at, c, 2), tangent(at, e, 2)));
    });
    return out;
  }
  const trim = Math.max(1, Math.round((soft * H) / step));
  const runs = corners.map((c, i) => {
    const e = i + 1 < corners.length ? corners[i + 1] : corners[0] + n;
    const t = Math.min(trim, Math.floor((e - c - 2) / 2));
    const run = [];
    for (let j = c + Math.max(0, t); j <= e - Math.max(0, t); j++) run.push(at(j));
    return run.length > 1 ? run : [at(c), at(e)];
  });
  const m = runs.length;
  const dirs = runs.map((r) => {
    const q = Math.min(r.length - 1, Math.max(2, Math.round((0.05 * H) / step)));
    return [unit(r[0], r[q]), unit(r[r.length - 1], r[r.length - 1 - q])];
  });
  const joint = corners.map((c, i) => { // corner before run i
    const A = runs[(i + m - 1) % m], B = runs[i];
    const a = A[A.length - 1], b = B[0], da = dirs[(i + m - 1) % m][1], db = dirs[i][0];
    const den = da[0] * db[1] - da[1] * db[0];
    const raw = at(c);
    if (Math.abs(den) < 0.3) return raw;
    const t = ((b[0] - a[0]) * db[1] - (b[1] - a[1]) * db[0]) / den;
    const x = [a[0] + da[0] * t, a[1] + da[1] * t];
    return Math.hypot(x[0] - raw[0], x[1] - raw[1]) < soft * 2.2 * H ? x : raw;
  });
  const out = [{ x: joint[0][0], y: joint[0][1] }];
  runs.forEach((r, i) => {
    const full = [joint[i], ...r, joint[(i + 1) % m]];
    out.push(...fitRun(full, T, dirs[i][0], [-dirs[i][1][0], -dirs[i][1][1]]));
  });
  return out;
}
const unit = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
const tangent = (at, i, k) => unit(at(i - k), at(i + k));

function fitRun(r, T, t0, t1) {
  const a = r[0], b = r[r.length - 1];
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6;
  let far = 0;
  const off = (p) => { // distance to the chord itself, not to the endless line through it
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (L * L)));
    return Math.hypot(p[0] - a[0] - t * (b[0] - a[0]), p[1] - a[1] - t * (b[1] - a[1]));
  };
  for (const p of r) far = Math.max(far, off(p));
  if (far < T * 1.15 || r.length < 4) return [{ x: b[0], y: b[1] }];
  // one quadratic: control point where the end tangents meet, else least squares through the middle
  const tries = [];
  const den = t0[0] * t1[1] - t0[1] * t1[0];
  if (Math.abs(den) > 0.05) {
    const u = ((b[0] - a[0]) * t1[1] - (b[1] - a[1]) * t1[0]) / den, v = ((b[0] - a[0]) * t0[1] - (b[1] - a[1]) * t0[0]) / den;
    if (u > 0 && v < 0 && u < 3 * L) tries.push([a[0] + t0[0] * u, a[1] + t0[1] * u]);
  }
  const D = [0];
  for (let i = 1; i < r.length; i++) D.push(D[i - 1] + Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]));
  let sx = 0, sy = 0, sw = 0;
  for (let i = 1; i < r.length - 1; i++) {
    const t = D[i] / D[r.length - 1], w = 2 * t * (1 - t);
    sx += w * (r[i][0] - (1 - t) ** 2 * a[0] - t * t * b[0]);
    sy += w * (r[i][1] - (1 - t) ** 2 * a[1] - t * t * b[1]);
    sw += w * w;
  }
  tries.push([sx / sw, sy / sw]);
  for (const c of tries) if (quadError(r, a, c, b) < T) return [{ cx: c[0], cy: c[1], x: b[0], y: b[1] }];
  // split where the run is farthest from its chord, or halfway for S-shapes
  let mi = r.length >> 1, best = -1;
  for (let i = 2; i < r.length - 2; i++) {
    const d = off(r[i]) - Math.abs(i - r.length / 2) * (far / r.length) * 0.8;
    if (d > best) { best = d; mi = i; }
  }
  mi = Math.max(1, Math.min(r.length - 2, mi));
  const s = Math.min(3, mi, r.length - 1 - mi), tm = unit(r[mi - s], r[mi + s]);
  return [...fitRun(r.slice(0, mi + 1), T, t0, tm), ...fitRun(r.slice(mi), T, tm, t1)];
}
function quadError(r, a, c, b) {
  let e = 0, j = 0;
  const N = 24, q = [];
  for (let i = 0; i <= N; i++) { const t = i / N; q.push([(1 - t) ** 2 * a[0] + 2 * t * (1 - t) * c[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * c[1] + t * t * b[1]]); }
  for (const p of r) {
    let d = Infinity;
    for (let i = Math.max(0, j - 2); i < Math.min(N, j + 6); i++) {
      const [x0, y0] = q[i], dx = q[i + 1][0] - x0, dy = q[i + 1][1] - y0, l = dx * dx + dy * dy || 1e-9;
      const t = Math.max(0, Math.min(1, ((p[0] - x0) * dx + (p[1] - y0) * dy) / l));
      const h = Math.hypot(p[0] - x0 - t * dx, p[1] - y0 - t * dy);
      if (h < d) { d = h; j = i; }
    }
    e = Math.max(e, d);
  }
  return e;
}

/**
 * Trace a mask into font units. `H` = mask pixels per cap height, `cap` = font units per cap height,
 * `top` = height of the mask's first row above the baseline, in cap heights.
 */
export function trace(mask, H, cap, top, { slant = 0, tol, minArea = 0.0012 } = {}) {
  const k = cap / H, out = [];
  const loops = contours(mask), most = Math.max(0, ...loops.map((l) => Math.abs(loopArea(l))));
  for (const loop of loops) {
    if (Math.abs(loopArea(loop)) < Math.min(minArea * H * H, most * 0.5)) continue; // specks, never the mark itself
    const map = (x, y) => { const Y = top * cap - y * k; return [x * k + Y * slant, Y]; };
    out.push(fitLoop(loop, H, { tol }).map((s) => {
      const [x, y] = map(s.x, s.y);
      if (s.cx === undefined) return { x: Math.round(x), y: Math.round(y) };
      const [cx, cy] = map(s.cx, s.cy);
      return { x: Math.round(x), y: Math.round(y), cx: Math.round(cx), cy: Math.round(cy) };
    }));
  }
  return out;
}
export const pathOf = (cs, sx = 1, sy = -1, dx = 0, dy = 0) => cs.map((c) => c.map((s, i) => {
  const X = (v) => +(v * sx + dx).toFixed(2), Y = (v) => +(v * sy + dy).toFixed(2);
  return i === 0 ? `M${X(s.x)} ${Y(s.y)}` : s.cx === undefined ? `L${X(s.x)} ${Y(s.y)}` : `Q${X(s.cx)} ${Y(s.cy)} ${X(s.x)} ${Y(s.y)}`;
}).join('') + 'Z').join('');
