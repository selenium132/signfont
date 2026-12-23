// Small typed-array image helpers. Everything here runs in a worker or in Node.

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Separable box blur repeated three times: close to a gaussian of the given sigma. */
export function blur(src, w, h, sigma) {
  if (sigma < 0.3) return Float32Array.from(src);
  let a = Float32Array.from(src);
  let b = new Float32Array(w * h);
  const ideal = Math.sqrt((12 * sigma * sigma) / 3 + 1);
  const r = Math.max(1, Math.round((ideal - 1) / 2));
  for (let i = 0; i < 3; i++) {
    boxH(a, b, w, h, r);
    boxV(b, a, w, h, r);
  }
  return a;
}
function boxH(s, d, w, h, r) {
  const n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const o = y * w;
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += s[o + clamp(k, 0, w - 1)];
    for (let x = 0; x < w; x++) {
      d[o + x] = sum / n;
      sum += s[o + Math.min(w - 1, x + r + 1)] - s[o + Math.max(0, x - r)];
    }
  }
}
function boxV(s, d, w, h, r) {
  const n = 2 * r + 1;
  const sum = new Float32Array(w);
  for (let k = -r; k <= r; k++) {
    const o = clamp(k, 0, h - 1) * w;
    for (let x = 0; x < w; x++) sum[x] += s[o + x];
  }
  for (let y = 0; y < h; y++) {
    const o = y * w;
    const p = Math.min(h - 1, y + r + 1) * w;
    const q = Math.max(0, y - r) * w;
    for (let x = 0; x < w; x++) {
      d[o + x] = sum[x] / n;
      sum[x] += s[p + x] - s[q + x];
    }
  }
}

/** Bilinear sample with edge clamping. */
export function sample(f, w, h, x, y) {
  x = clamp(x, 0, w - 1.001);
  y = clamp(y, 0, h - 1.001);
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, o = y0 * w + x0;
  const dx = w > 1 ? 1 : 0, dy = h > 1 ? w : 0;
  return (f[o] * (1 - fx) + f[o + dx] * fx) * (1 - fy) + (f[o + dy] * (1 - fx) + f[o + dy + dx] * fx) * fy;
}

/** Area-ish resize of an RGBA image so its long side is at most `max`. */
export function shrink(img, max) {
  const s = Math.min(1, max / Math.max(img.width, img.height));
  if (s === 1) return img;
  const w = Math.round(img.width * s), h = Math.round(img.height * s);
  const out = new Uint8ClampedArray(w * h * 4);
  const kx = img.width / w, ky = img.height / h;
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor(y * ky), y1 = Math.max(y0 + 1, Math.floor((y + 1) * ky));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor(x * kx), x1 = Math.max(x0 + 1, Math.floor((x + 1) * kx));
      let r = 0, g = 0, b = 0, n = 0;
      for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
        const o = (j * img.width + i) * 4;
        r += img.data[o]; g += img.data[o + 1]; b += img.data[o + 2]; n++;
      }
      const o = (y * w + x) * 4;
      out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = 255;
    }
  }
  return { width: w, height: h, data: out };
}

/** Split into luma and two opponent channels, all roughly 0..1. */
export function channels(img) {
  const n = img.width * img.height;
  const L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n);
  for (let i = 0, o = 0; i < n; i++, o += 4) {
    const r = img.data[o] / 255, g = img.data[o + 1] / 255, b = img.data[o + 2] / 255;
    L[i] = 0.3 * r + 0.59 * g + 0.11 * b;
    A[i] = r - g;
    B[i] = 0.5 * (r + g) - b;
  }
  return { L, A, B };
}

/** Otsu threshold of a float field, with the separation (0..1) it achieves. */
export function otsu(f) {
  let lo = Infinity, hi = -Infinity;
  for (const v of f) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const N = 128, hist = new Float64Array(N), k = (N - 1) / (hi - lo || 1);
  for (const v of f) hist[((v - lo) * k) | 0]++;
  let sum = 0;
  for (let i = 0; i < N; i++) sum += i * hist[i];
  let wB = 0, sB = 0, best = -1, t = 0, tot = f.length;
  let varT = 0;
  const mean = sum / tot;
  for (let i = 0; i < N; i++) varT += hist[i] * (i - mean) ** 2;
  for (let i = 0; i < N; i++) {
    wB += hist[i];
    if (!wB || wB === tot) continue;
    sB += i * hist[i];
    const v = wB * (tot - wB) * (sB / wB - (sum - sB) / (tot - wB)) ** 2;
    if (v > best) { best = v; t = i; }
  }
  return { t: lo + (t + 0.5) / k, sep: best / tot / (varT || 1) };
}

/** Connected components (8-way) of f>0. Returns labels and boxes. */
export function components(mask, w, h) {
  const lab = new Int32Array(w * h);
  const comps = [];
  const stack = [];
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || lab[s]) continue;
    const id = comps.length + 1;
    const c = { id, x0: w, y0: h, x1: 0, y1: 0, area: 0 };
    lab[s] = id;
    stack.push(s);
    while (stack.length) {
      const p = stack.pop(), x = p % w, y = (p / w) | 0;
      c.area++;
      if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x;
      if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const q = Y * w + X;
        if (mask[q] && !lab[q]) { lab[q] = id; stack.push(q); }
      }
    }
    c.x1++; c.y1++;
    comps.push(c);
  }
  return { lab, comps };
}
