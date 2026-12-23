// A pen described by a handful of numbers. We fit it to the letters a sign has, then use it for the
// letters the sign does not have.
import { SKELETON, strokesOf } from './skeleton.js';
import { clamp, blur, sample } from './img.js';

/**
 * v    stem width, share of cap height          h     bar width, share of cap height
 * n    curve squareness (2 = ellipse)           cut   true: corners are cut straight, as in block lettering
 * end  'round' | 'flat' stroke ends             serif half-length of foot serifs beyond the stem, 0 = none
 * nick  size of a straight-cut corner on the outside, when the sign shows one
 * waist height of the middle bar                wide  width multiplier
 * taper how much heavier the top is than the foot   soft  radius worn off the corners
 * bridge gap a stencil needs to hold its middles in    wob   how far a hand-made edge strays
 * xh   x-height, asc ascender, desc descender (shares of cap height)
 */
export const DEFAULT_PEN = { v: 0.17, h: 0.15, n: 2.3, cut: false, end: 'flat', serif: 0, waist: 0.52, wide: 1, xh: 0.7, asc: 1.03, desc: 0.26, rot: 0, taper: 0, soft: 0, bridge: 0, wob: 0 };

/** Ink box of a letter with this pen, as shares of cap height: width, bottom, top. */
export function inkBox(ch, pen) {
  const s = SKELETON[ch];
  const pad = sidePad(ch, pen);
  // skeleton widths are for a stem of .17; heavier pens need wider letters to keep their counters
  const spine = pen.serif && SPINE.includes(ch) && !SERIFED.includes(ch) ? pen.serif : 0;
  const w = spine + (s.r === 0 ? 2 * pad : Math.max(s.r * pen.wide + (pen.v - 0.17) * (/[MWmw]/.test(ch) ? 1.6 : 0.8), 2 * pad + 0.02));
  if (s.z === 'cap') return { w, y0: 0, y1: 1 };
  if (s.z === 'punct') {
    const r = pen.h / 2;
    if (ch === '.') return { w, y0: 0, y1: pen.h };
    if (ch === ',') return { w: pen.v + 0.06, y0: -0.16, y1: pen.h };
    if (ch === '-') return { w: Math.max(w, 0.24 + pen.v * 0.5), y0: 0.42 - r, y1: 0.42 + r };
    if (ch === "'") return { w, y0: 0.7, y1: 1 };
    if (ch === ':') return { w, y0: 0, y1: 0.62 + r };
    if (ch === '+') return { w, y0: 0.16, y1: 0.7 };
    return { w, y0: 0, y1: 1 };
  }
  return { w, y0: s.z.includes('d') ? -pen.desc : 0, y1: s.z.includes('a') ? pen.asc : pen.xh };
}
const SERIFED = 'AFHIKMNPRTVWXYfhiklmnpqrvwxy';
const SPINE = 'BDEFLPR'; // a stem on the left with arms or bowls to its right
const sidePad = (ch, pen) => (pen.serif && SERIFED.includes(ch) && ch !== 'T' ? pen.v / 2 + pen.serif : pen.v / 2);

// letters whose left / right side is the end of a slanted stroke
const SLANT_L = 'AVWXYvwxy', SLANT_R = 'AVWXYvwxy';
/** How far the outside of a slanted stroke, cut level at the line, lies from its end point. */
function slantPad(ch, pen, W, runX, rise) {
  let p = pen.v / 2;
  for (let i = 0; i < 4; i++) { const dx = Math.max(0.02, runX * (W - 2 * p)), L = Math.hypot(dx, rise), half = (Math.hypot(pen.v * rise, pen.h * dx) / 2 / L) ; p = Math.min(W * 0.4, (half * L) / rise + (pen.h / 2) * (dx / rise)); }
  return p;
}
const RUN = { A: 0.5, V: 0.5, v: 0.5, W: 0.26, w: 0.26, X: 1, x: 1, Y: 0.5, y: 0.5, K: 0.64, k: 0.64, R: 0.5 }, RISE = { Y: 0.56, y: 0.96, K: 0.6, k: 0.6, R: 0.52 };

/** Flatten a letter to line segments in units of cap height. ends: which stroke ends are free. */
function segments(ch, pen, W) {
  const s = SKELETON[ch], out = [];
  const pad = Math.min(sidePad(ch, pen), W / 2);
  const zoneTop = s.z === 'cap' || s.z === 'punct' ? 1 : pen.xh;
  const r = pen.h / 2;
  const env = { W: pen.waist, A: (pen.asc - r) / (zoneTop - 2 * r) - r / (zoneTop - 2 * r), D: (pen.desc) / (zoneTop - 2 * r) };
  const spine = pen.serif && SPINE.includes(ch) && !SERIFED.includes(ch) ? pen.serif : 0;
  let padL = pad, padR = pad, leg = 0;
  const dip = pen.neat && pen.end === 'flat' && ch === 'M' ? r + 0.2 * clamp((pen.v - 0.1) * 10, 0, 1) : 0; // a heavy M is kept open by stopping its middle short of the line
  if (pen.neat && pen.end === 'flat' && !(pen.serif && SERIFED.includes(ch))) { const q = RUN[ch] && slantPad(ch, pen, W, RUN[ch], (RISE[ch] || 1) * (zoneTop - pen.h)); if (SLANT_L.includes(ch)) padL = q; if (SLANT_R.includes(ch)) padR = q; if ('RKk'.includes(ch)) leg = q; }
  const X = (x) => padL + spine + x * (W - spine - padL - padR);
  const Y = (y) => r + y * (zoneTop - 2 * r);
  for (const st of strokesOf(ch)) {
    let px = 0, py = 0, pts = [];
    for (const { op, pt } of st) {
      const x = pt[0](env), y = pt[1](env);
      if ('MLml'.includes(op)) pts.push([X(x), Y(y)]);
      else quarter(pts, X(px), Y(py), X(x), Y(y), op === 'h', pen);
      px = x; py = y;
    }
    if (leg) for (const [i, q] of [[0, st[0]], [pts.length - 1, st[st.length - 1]]]) if (pts.length === 2 && Math.abs(pts[i][0] - (W - pad)) < 0.06 * W) pts[i][0] = W - leg; // the slanted ends of K and R, not their joints
    if (dip) for (const q of pts) if (Math.abs(q[0] - W / 2) < 0.01 && q[1] < r + 0.01) q[1] = dip;
    pts.a0 = st[0].op === 'm';
    pts.a1 = st[st.length - 1].op === 'l';
    out.push(pts);
  }
  return out;
}
function quarter(pts, x0, y0, x1, y1, horizFirst, pen) {
  if (pen.cut) {
    const k = pen.cut === true ? 0.42 : pen.cut; // straight-cut corner: run, diagonal, run
    const least = Math.min(Math.abs(x1 - x0), Math.abs(y1 - y0)), m = (pen.nick ? Math.max(0, least - Math.max(0.012, pen.nick - 0.29 * pen.v)) : least * (1 - k)) + 0.0001;
    const sx = Math.sign(x1 - x0), sy = Math.sign(y1 - y0);
    if (horizFirst) pts.push([x1 - sx * m, y0], [x1, y0 + sy * m], [x1, y1]);
    else pts.push([x0, y1 - sy * m], [x0 + sx * m, y1], [x1, y1]);
    return;
  }
  const N = 9, e = 2 / pen.n;
  for (let i = 1; i <= N; i++) {
    const t = (i / N) * Math.PI / 2;
    const s = Math.pow(Math.sin(t), e), c = 1 - Math.pow(Math.max(0, Math.cos(t)), e);
    pts.push(horizFirst ? [x0 + (x1 - x0) * s, y0 + (y1 - y0) * c] : [x0 + (x1 - x0) * c, y0 + (y1 - y0) * s]);
  }
}

/**
 * Draw a letter to a soft mask. `H` = pixels per cap height; the mask covers the ink box plus `m` pixels.
 * The nib is an ellipse, so distances are measured after squashing space until the nib is a unit circle.
 */
export function draw(ch, pen, H, { width, m = 0 } = {}) {
  const box = inkBox(ch, pen);
  const W = width ?? box.w;
  const w = Math.max(1, Math.round(W * H)) + 2 * m, h = Math.max(1, Math.round((box.y1 - box.y0) * H)) + 2 * m;
  const out = new Float32Array(w * h);
  const a = pen.v / 2, b = pen.h / 2;
  const cr = Math.cos(pen.rot || 0), sr = Math.sin(pen.rot || 0);
  const flat = pen.end === 'flat';
  const paths = segments(ch, pen, W);
  const segs = [];
  const zone = 'cap punct'.includes(SKELETON[ch].z) ? 1 : pen.xh;
  const line = (y) => Math.abs(y - b) < 0.012 || Math.abs(y - (zone - b)) < 0.012;
  const edge = (ux, uy) => Math.hypot(a * (ux * cr + uy * sr), b * (-ux * sr + uy * cr)); // centre line to edge, seen along (ux, uy)
  const meetAt = (clip, [mx, my], [nx, ny], [ox, oy]) => {
    const ex = nx - mx, ey = ny - my, l = Math.hypot(ex, ey) || 1e-6;
    let ux = -ey / l, uy = ex / l; if (ux * (ox - mx) + uy * (oy - my) > 0) { ux = -ux; uy = -uy; }
    clip.push([ux, uy, ux * mx + uy * my + edge(ux, uy) * (1 + (pen.taper || 0) * (my / zone - 0.5))]);
  };
  // the point of an A, V, M or W is as wide as a stem on a painted sign, never sharp
  if (flat && pen.neat) for (const p of paths) for (let i = p.length - 2; i > 0; i--) {
    const [x, y] = p[i], d0 = [p[i - 1][0] - x, p[i - 1][1] - y], d1 = [p[i + 1][0] - x, p[i + 1][1] - y];
    if (!line(y) || Math.sign(d0[1]) !== Math.sign(d1[1]) || Math.min(Math.abs(d0[0]), Math.abs(d1[0]), Math.abs(d0[1]), Math.abs(d1[1])) < 0.04) continue;
    const half = [d0, d1].map(([dx, dy]) => { const l = Math.hypot(dx, dy); return (edge(dy / l, -dx / l) * l) / Math.abs(dy) - b * Math.abs(dx / dy); });
    const t = pen.v / 2 - (half[0] + half[1]) / 2; if (t > 0.004) p.splice(i, 1, [x - t * Math.sign(d1[0]), y], [x + t * Math.sign(d1[0]), y]);
  }
  for (const p of paths) {
    const closed = p.length > 2 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 1e-6;
    const sharp = (i) => { // a corner the pen turns hard at; flat pens get a filled corner there
      if (i <= 0 || i >= p.length - 1) return false;
      const [a0, b0] = [p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]], [a1, b1] = [p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]];
      return (a0 * a1 + b0 * b1) / (Math.hypot(a0, b0) * Math.hypot(a1, b1) || 1) < 0.6;
    };
    if (p.length === 2 && Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) < 0.02) { // a dot
      const [x, y] = p[0];
      if (flat) segs.push({ rect: [x - a, y - b, x + a, y + b] });
      else segs.push({ x0: x, y0: y, x1: x, y1: y + 0.001 });
      continue;
    }
    for (let i = 1; i < p.length; i++) {
      let [x0, y0] = p[i - 1], [x1, y1] = p[i];
      const first = i === 1 && !closed, last = i === p.length - 1 && !closed;
      const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1e-6;
      const steep = Math.abs(dy) > 0.45 * Math.abs(dx), square = Math.min(Math.abs(dx), Math.abs(dy)) < 0.02 * L;
      // A slanted stroke that reaches the baseline or the top runs past it and is cut level there.
      const level = (y) => flat && steep && !square && (Math.abs(y - b) < 0.012 || Math.abs(y - (zone - b)) < 0.012);
      const e0 = first || sharp(i - 1), e1 = last || sharp(i);
      const l0 = first && !p.a0 && level(y0), l1 = last && !p.a1 && level(y1);

      const c0 = (first && p.a0) || (flat && e0 && (first || square)), c1 = (last && p.a1) || (flat && e1 && (last || square));
      const ext = L > 0.12 ? (Math.abs(dx) > Math.abs(dy) ? a : b) : 0, far = a + b + 0.04;
      // two slanted strokes meeting at the edge (A, V, M, W): square the tip off with a small block
      // so where a slanted stroke meets another one, both run on and each stops at the other's outer edge
      const clip = [];
      const slanted = (j) => Math.min(Math.abs(p[j][0] - p[j - 1][0]), Math.abs(p[j][1] - p[j - 1][1])) > 0.02 * Math.hypot(p[j][0] - p[j - 1][0], p[j][1] - p[j - 1][1]);
      const m0 = pen.neat && flat && !first && sharp(i - 1) && (slanted(i) || slanted(i - 1)) && (line(y0) || ch === 'M'), m1 = pen.neat && flat && !last && sharp(i) && (slanted(i) || slanted(i + 1)) && (line(y1) || ch === 'M');
      if (!pen.neat && e1 && !last && !square && level(y1)) { const n = p[i + 1]; if (Math.min(Math.abs(n[0] - x1), Math.abs(n[1] - y1)) > 0.02) segs.push({ rect: [x1 - a, y1 - b, x1 + a, y1 + b] }); }
      if (m0) { const [q0, q1] = p[i - 2]; const keep = p[i - 1]; meetAt(clip, keep, [q0, q1], [x1, y1]); }
      if (m1) { const [q0, q1] = p[i + 1]; const keep = p[i]; meetAt(clip, keep, [q0, q1], [x0, y0]); }
      const top = (y) => y > zone / 2, cut = l0 || l1 ? [(l0 && !top(y0)) || (l1 && !top(y1)), (l0 && top(y0)) || (l1 && top(y1))] : m0 || m1 ? [false, false] : null;
      if (cut) { if (m0 && line(y0)) cut[top(y0) ? 1 : 0] = true; if (m1 && line(y1)) cut[top(y1) ? 1 : 0] = true; }
      if ((c0 || m0) && !(first && p.a0)) { const q = l0 || m0 ? far : ext; x0 -= (dx / L) * q; y0 -= (dy / L) * q; }
      if ((c1 || m1) && !(last && p.a1)) { const q = l1 || m1 ? far : ext; x1 += (dx / L) * q; y1 += (dy / L) * q; }
      segs.push({ x0, y0, x1, y1, c0, c1, cut, clip });
    }
    if (pen.serif && SERIFED.includes(ch)) {
      for (const [e, q] of [[p[0], p[1]], [p[p.length - 1], p[p.length - 2]]]) {
        const onLine = Math.abs(e[1] - b) < 0.01 || Math.abs(e[1] - (1 - b)) < 0.01;
        if (onLine && Math.abs(q[1] - e[1]) > 0.2 && !(ch === 'T' && e[1] > 0.5)) {
          const t = Math.min(b, pen.v * 0.33), y = e[1] < 0.5 ? t : 1 - t;
          segs.push({ rect: [e[0] - a - pen.serif, y - t, e[0] + a + pen.serif, y + t] });
        }
      }
    }
  }
  if (pen.serif) {
    const t = Math.min(b, pen.v * 0.33);
    // the outer half of the foot and head on letters with a spine
    if (SPINE.includes(ch)) { const x = paths[0][ch === 'L' ? 0 : 'EF'.includes(ch) ? 1 : 0][0]; for (const y of [t, 1 - t]) segs.push({ rect: [x - a - pen.serif, y - t, x + a, y + t] }); }
    // beaks: the free end of a horizontal arm, or of a curve, turns back toward the middle
    if ('EFLTZCGS2'.includes(ch)) for (const p of paths) for (const [e, q] of [[p[0], p[1]], [p[p.length - 1], p[p.length - 2]]]) {
      const curve = 'CGS2'.includes(ch), top = e[1] > 0.5;
      if (curve ? Math.abs(e[1] - 0.5) < 0.12 || (ch === '2' && !top) : Math.abs(e[1] - q[1]) > 0.02 || (Math.abs(e[1] - b) > 0.02 && Math.abs(e[1] - 1 + b) > 0.02)) continue;
      const out = e[0] > q[0] || (curve && e[0] > W / 2) ? 1 : -1, x1 = e[0] + out * a, x0 = x1 - out * Math.max(0.06, pen.v * 0.6);
      const len = curve ? 0 : pen.h + pen.serif * 1.5, edge = top ? 1 : 0;
      const ys = curve ? (top ? [e[1] - b * 0.4, 1] : [0, e[1] + b * 0.4]) : top ? [1 - len, 1] : [0, len];
      segs.push({ rect: [Math.min(x0, x1), Math.min(...ys, edge), Math.max(x0, x1), Math.max(...ys, edge)] });
    }
  }
  // work in nib space
  const T = (x, y) => { const X = x * cr + y * sr, Y = -x * sr + y * cr; return [X / a, Y / b]; };
  for (const s of segs) {
    if (s.rect) {
      const [rx0, ry0, rx1, ry1] = s.rect;
      const X0 = rx0 * H + m, X1 = rx1 * H + m, Y0 = (box.y1 - ry1) * H + m, Y1 = (box.y1 - ry0) * H + m;
      for (let y = Math.max(0, Math.floor(Y0)); y < Math.min(h, Math.ceil(Y1)); y++) for (let x = Math.max(0, Math.floor(X0)); x < Math.min(w, Math.ceil(X1)); x++) {
        const cov = clamp(Math.min(x + 1, X1) - Math.max(x, X0), 0, 1) * clamp(Math.min(y + 1, Y1) - Math.max(y, Y0), 0, 1);
        const o = y * w + x;
        if (cov > out[o]) out[o] = cov;
      }
      continue;
    }
    const [ax, ay] = T(s.x0, s.y0), [bx, by] = T(s.x1, s.y1);
    const dx = bx - ax, dy = by - ay, LL = dx * dx + dy * dy || 1e-9;
    const reach = Math.max(a, b) + 1.5 / H;
    const X0 = Math.max(0, Math.floor((Math.min(s.x0, s.x1) - reach) * H + m)), X1 = Math.min(w, Math.ceil((Math.max(s.x0, s.x1) + reach) * H + m));
    const Y0 = Math.max(0, Math.floor((box.y1 - Math.max(s.y0, s.y1) - reach) * H + m)), Y1 = Math.min(h, Math.ceil((box.y1 - Math.min(s.y0, s.y1) + reach) * H + m));
    const rdx = s.x1 - s.x0, rdy = s.y1 - s.y0, rL = Math.hypot(rdx, rdy) || 1e-9;
    for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) {
      const ux = (x + 0.5 - m) / H, uy = box.y1 - (y + 0.5 - m) / H;
      const [qx, qy] = T(ux, uy);
      const t = clamp(((qx - ax) * dx + (qy - ay) * dy) / LL, 0, 1);
      const ex = qx - ax - t * dx, ey = qy - ay - t * dy, d = Math.hypot(ex, ey) || 1e-6;
      // (1 - d) is in nib radii; divide by its slope to get pixels, so thin and thick sides blur alike
      let c = clamp(((1 + (pen.taper || 0) * (uy / zone - 0.5) - d) * H) / Math.hypot(ex / d / a, ey / d / b) + 0.5, 0, 1);
      if (c > 0 && (s.c0 || s.c1)) {
        const al = ((ux - s.x0) * rdx + (uy - s.y0) * rdy) / rL;
        if (s.c0) c = Math.min(c, clamp(al * H + 0.5, 0, 1));
        if (s.c1) c = Math.min(c, clamp((rL - al) * H + 0.5, 0, 1));
      }
      if (s.cut) c = Math.min(c, s.cut[1] ? clamp((zone - uy) * H + 0.5, 0, 1) : 1, s.cut[0] ? clamp(uy * H + 0.5, 0, 1) : 1);
      if (c > 0 && s.clip) for (const [nx, ny, k] of s.clip) c = Math.min(c, clamp((k - nx * ux - ny * uy) * H + 0.5, 0, 1));
      const o = y * w + x;
      if (c > out[o]) out[o] = c;
    }
  }
  let data = out;
  if (pen.wob) data = stray(data, w, h, H, pen.wob, ch);
  if (pen.soft) { const g = blur(padded(data, w, h, 6 + Math.ceil(pen.soft * H * 3)), w + 12 + 2 * Math.ceil(pen.soft * H * 3), h + 12 + 2 * Math.ceil(pen.soft * H * 3), pen.soft * H), q = 6 + Math.ceil(pen.soft * H * 3), W2 = w + 2 * q, k = Math.max(1, pen.soft * H * 1.6); data = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data[y * w + x] = clamp((g[(y + q) * W2 + x + q] - 0.5) * k + 0.5, 0, 1); }
  const r = { w, h, data, m, W, y0: box.y0, y1: box.y1 };
  return pen.bridge ? bridged(ch, r, pen, H) : r;
}
const padded = (d, w, h, p) => { const W = w + 2 * p, o = new Float32Array(W * (h + 2 * p)); for (let y = 0; y < h; y++) o.set(d.subarray(y * w, (y + 1) * w), (y + p) * W + p); return o; };
/** A hand never repeats itself: move edges along slow waves, different for each letter, the same every time. */
function stray(d, w, h, H, amp, ch) {
  const o = new Float32Array(w * h), z = ch.codePointAt(0) * 1.7, A = amp * H;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / H, v = y / H;
    o[y * w + x] = sample(d, w, h, x + A * (Math.sin(v * 5.1 + z) + 0.5 * Math.sin(v * 11 + u * 4 + z * 2)), y + A * (Math.sin(u * 5.7 + z * 3) + 0.4 * Math.sin(u * 9 + v * 5 + z)));
  }
  return o;
}
// Where a stencil cutter leaves the bridges: down the middle of round letters, beside the stem of the others.
const MID = 'CGOQSUJ023689ceosu&?A', STEM = 'BDEFHKLPRbhkp';
export function bridged(ch, r, pen, H) {
  const g = pen.bridge * H, m = r.m || 0, at = MID.includes(ch) ? r.w / 2 - g / 2 : STEM.includes(ch) ? m + pen.v * H * (pen.stem || 1) : ch === '4' ? r.w * 0.78 - pen.v * H * 0.75 - g : null;
  if (at === null) return r;
  const data = r.data.slice();
  const band = (a) => { for (let x = Math.max(0, Math.floor(a)); x < Math.min(r.w, Math.ceil(a + g)); x++) { const cov = Math.min(x + 1, a + g) - Math.max(x, a); for (let y = 0; y < r.h; y++) data[y * r.w + x] = Math.min(data[y * r.w + x], 1 - cov); } };
  band(at);
  if (ch === 'H') band(r.w - at - g);
  return { ...r, data };
}
/** The bridge width a sign uses, 0 when its letters are whole. */
export function findBridge(known, R) {
  const gaps = [], stems = []; let could = 0;
  for (const [ch, m] of Object.entries(known)) {
    const mid = 'CGOQ03689S'.includes(ch), side = 'BDEFKLPR'.includes(ch);
    if (!mid && !side) continue;
    could++;
    let best = 0, from = 0;
    for (let x = 1, n = 0; x < m.w - 1; x++) {
      let ink = 0;
      for (let y = 0; y < m.h; y++) ink += m.data[y * m.w + x] > 0.5;
      if (ink < 0.03 * m.h) { n++; if (n > best && (mid ? Math.abs(x / m.w - 0.5) < 0.2 : x < 0.6 * m.w)) { best = n; from = x - n + 1; } } else n = 0;
    }
    if (best > 0.015 * R) { gaps.push(best / R); if (side) stems.push(from / R); }
  }
  gaps.sort((a, b) => a - b); stems.sort((a, b) => a - b);
  return gaps.length >= Math.max(2, 0.5 * could) ? { bridge: gaps[gaps.length >> 1], stemAt: stems[stems.length >> 1] } : { bridge: 0 };
}

const CORNERS = { B: [1, 3], C: [0, 1, 2, 3], D: [1, 3], G: [0, 1, 2, 3], J: [2, 3], O: [0, 1, 2, 3], P: [1], Q: [0, 1], R: [1], S: [0, 1, 2, 3], U: [2, 3], 0: [0, 1, 2, 3], 2: [0, 1], 3: [1, 3], 5: [3], 6: [0, 2, 3], 8: [0, 1, 2, 3], 9: [0, 1, 3] };
/**
 * Are the corners cut or curved? What a corner leaves of its square tells: a straight cut leaves half of it
 * empty, a curve less. -> { nick } for cut, { round: true } for curved, {} when the sign has no such corner.
 */
export function findNick(known, R) {
  const s = [], leg = [];
  for (const [c, m] of Object.entries(known)) for (const q of CORNERS[c] || []) {
    const e = [], N = Math.min(m.h, Math.round(0.45 * R));
    for (let y = 0; y < N; y++) { let x = 0; while (x < m.w && m.data[(q & 2 ? m.h - 1 - y : y) * m.w + (q & 1 ? m.w - 1 - x : x)] < 0.5) x++; e.push(x); }
    const lo = Math.min(...e), a = e[2] - lo, b = e.findIndex((v) => v <= lo + 3);
    if (a < 0.05 * R || b < 0.05 * R) continue;
    let sum = 0; for (let y = 2; y < b; y++) sum += e[y] - lo;
    s.push(sum / (a * (b - 2))); leg.push((a + b) / 2 / R);
  }
  if (s.length < 3) return {};
  s.sort((a, b) => a - b); leg.sort((a, b) => a - b);
  return s[s.length >> 1] > 0.5 ? { nick: leg[leg.length >> 1], cut: true, end: 'flat' } : s[s.length >> 1] < 0.47 ? { round: true } : {};
}

/** Overlap score of two equal-size soft masks. */
export function iou(a, b) {
  let i = 0, u = 0;
  for (let k = 0; k < a.length; k++) { i += Math.min(a[k], b[k]); u += Math.max(a[k], b[k]); }
  return u ? i / u : 0;
}
export function resizeMask(m, W, H) {
  const out = new Float32Array(W * H), kx = m.w / W, ky = m.h / H;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const x0 = x * kx, x1 = (x + 1) * kx, y0 = y * ky, y1 = (y + 1) * ky;
    let s = 0, n = 0;
    for (let j = Math.floor(y0); j < Math.min(m.h, Math.ceil(y1)); j++) for (let i = Math.floor(x0); i < Math.min(m.w, Math.ceil(x1)); i++) {
      const c = (Math.min(x1, i + 1) - Math.max(x0, i)) * (Math.min(y1, j + 1) - Math.max(y0, j));
      s += c * m.data[j * m.w + i]; n += c;
    }
    out[y * W + x] = n ? s / n : 0;
  }
  return out;
}

/**
 * Fit the pen. `glyphs` = [{ch, mask, H}] where mask is tight around the ink and H is its cap height in
 * mask pixels. Coordinate descent on mean overlap; small rasters keep it well under a second.
 */
export function fitPen(glyphs, start = {}) {
  const R = 40;
  const use = glyphs.filter((g) => SKELETON[g.ch] && SKELETON[g.ch].z !== 'punct').slice(0, 14).map((g) => {
    const W = Math.max(3, Math.round((g.mask.w / g.H) * R)), h = Math.max(3, Math.round((g.mask.h / g.H) * R));
    return { ch: g.ch, W, h, t: resizeMask(g.mask, W, h), w: W / R };
  });
  let pen = { ...DEFAULT_PEN, ...start };
  if (!use.length) return { pen, fit: 0, perLetter: {} };
  const one = (g, p) => {
    const box = inkBox(g.ch, p);
    const d = draw(g.ch, p, R, { width: g.w });
    if (d.h === g.h && d.w === g.W) return iou(d.data, g.t);
    // the letter's own height can differ by a pixel or two (overshoot, wobble)
    return iou(resizeMask(d, g.W, g.h), g.t) * (1 - Math.min(0.5, Math.abs(d.h - g.h) / R)) * (box ? 1 : 0);
  };
  const score = (p) => use.reduce((s, g) => s + one(g, p), 0) / use.length;
  const NEED = 0.008, WN = 0.004; // a small gain on a few letters is noise, not style
  let best = score(pen);
  const tryset = (patch, need = 1e-4) => {
    const p = { ...pen, ...patch };
    if (p.soft > 0.22 * Math.min(p.v, p.h)) p.soft = 0.22 * Math.min(p.v, p.h);
    if (p.v < 0.02 || p.h < 0.02 || p.v > 0.5 || p.h > 0.45 || p.waist < 0.3 || p.waist > 0.72 || p.serif < 0) return;
    const s = score(p);
    if (s > best + need) { best = s; pen = p; }
  };
  for (const k of [0.05, 0.09, 0.13, 0.22, 0.3]) tryset({ v: k, h: k * 0.9 });
  for (const step of [0.04, 0.02, 0.01]) {
    for (const s of [step, -step]) {
      tryset({ v: pen.v + s, h: pen.h + s }); tryset({ v: pen.v + s }); tryset({ h: pen.h + s });
      tryset({ waist: pen.waist + s }, WN);
    }
    if (!pen.nick) for (const n of [2, 2.5, 3.2, 4.5]) tryset({ n, cut: false }, pen.cut ? 0.004 : 1e-4);
    // a photo rounds every corner a little, so "worn" and "round" have to earn their place
    if (!pen.round && !pen.nick) for (const cut of [0.42, 0.62, 0.78]) { tryset({ cut }); if (!pen.cut) tryset({ cut, end: 'flat', soft: 0 }, -0.003); }
    if (!pen.nick) tryset({ end: pen.end === 'flat' ? 'round' : 'flat', soft: 0 }, pen.end === 'flat' ? 0.008 : -0.008);
    for (const s of [0, 0.05, 0.09, 0.13]) if (!s || use.some((g) => SERIFED.includes(g.ch))) tryset({ serif: s });
    for (const rot of [0, 0.45, -0.45]) tryset({ rot });
    if (!pen.nick) for (const t of [step * 6, -step * 6]) if (Math.abs(pen.taper + t) < 0.5) tryset({ taper: pen.taper + t }, NEED);
    if (pen.end === 'flat' && !pen.nick) for (const q of [0, 0.02, 0.04]) tryset({ soft: q }, q ? 0.009 : -0.009);
  }
  // width: how much wider or narrower this sign runs than the skeletons
  const ratios = use.filter((g) => SKELETON[g.ch].r > 0.3).map((g) => g.w / inkBox(g.ch, { ...pen, wide: 1 }).w).sort((a, b) => a - b);
  if (ratios.length) pen = { ...pen, wide: clamp(ratios[ratios.length >> 1], 0.45, 1.8) };
  return { pen, fit: best, perLetter: Object.fromEntries(use.map((g) => [g.ch, one(g, pen)])) };
}
