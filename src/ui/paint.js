// Painting words on a board: layout, missing characters, light and glow. Used for the wall and for your own photo.
import { homography } from '../engine/quad.js';

/** Typed text as this font can show it: missing characters become the font's own empty box. */
export const tidy = (s) => s.normalize('NFKC').replace(/[–—―]/g, '-').replace(/\s+/g, ' ').trim();
/** What a sign says, for reading it: painted quotes are not told apart. */
export const spoken = (s) => tidy(s).replace(/[‘’]/g, "'").replace(/[“”"]/g, '');
export const has = (set, ch) => ch === ' ' || set.has(ch) || set.has(ch.toLowerCase()) || set.has(ch.toUpperCase());
export const shown = (set, text) => [...text].map((c) => (has(set, c) ? c : '□')).join('');

/**
 * Wait until a canvas really draws with this font. WebKit can say a font is loaded and still draw the first words in
 * another one. Once it is in use, the stand-in named after it no longer changes the width.
 */
export async function usable(family, ms = 3000) {
  const c = document.createElement('canvas').getContext('2d'), w = (f) => { c.font = `100px "${family}", ${f}`; return c.measureText('Open late WiM 25').width; };
  for (const t = performance.now(); w('monospace') !== w('serif') && performance.now() - t < ms;) await new Promise((r) => setTimeout(r, 30));
}

const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af□]/;
/** The ways to break a text into n lines, at spaces, or anywhere between CJK characters. */
function breaks(text, n) {
  if (n === 1) return [[text]];
  const at = [];
  for (let i = 1; i < text.length; i++) if (text[i] === ' ') at.push([i, i + 1]); else if (CJK.test(text[i]) && CJK.test(text[i - 1])) at.push([i, i, 1]);
  if (!at.length && text.length > 14) at.push([text.length >> 1, text.length >> 1], [Math.ceil(text.length / 3), Math.ceil(text.length / 3)], [Math.ceil((2 * text.length) / 3), Math.ceil((2 * text.length) / 3)]);
  const out = [];
  const go = (from, k, start, acc) => { if (k === 0) { out.push(Object.assign([...acc, text.slice(start)], { cut: acc.cut || 0 })); return; } for (let i = from; i < at.length; i++) go(i + 1, k - 1, at[i][1], Object.assign([...acc, text.slice(start, at[i][0])], { cut: (acc.cut || 0) + (at[i][2] || 0) })); };
  go(0, n - 1, 0, []);
  return out;
}

/** Largest setting that stays inside the area. Letters never grow much past the sign's own. */
export function layout(ctx, family, text, [l, t, r, b], tall) {
  if (!text) return null;
  const W = r - l, H = b - t; let best = null;
  ctx.font = `100px "${family}"`;
  const seen = new Map(), size = (s) => { if (!seen.has(s)) { const m = ctx.measureText(s); seen.set(s, { w: m.actualBoundingBoxLeft + m.actualBoundingBoxRight, left: m.actualBoundingBoxLeft, up: m.actualBoundingBoxAscent, down: m.actualBoundingBoxDescent }); } return seen.get(s); };
  for (let n = 1; n <= 4; n++) for (const lines of breaks(text, n)) {
    if (lines.some((s) => !s.trim())) continue;
    const m = lines.map(size), wide = Math.max(...m.map((q) => q.w)), gap = 20;
    const high = m.reduce((s, q) => s + q.up + q.down, 0) + gap * (n - 1);
    const px = Math.min((100 * W) / wide, (100 * H) / high, (tall * 1.12) / 0.7), mean = m.reduce((s, q) => s + q.w, 0) / n, uneven = m.reduce((s, q) => s + Math.abs(q.w - mean), 0) / n / wide, score = px * (1 - 0.06 * (n - 1) - 0.12 * uneven - 0.5 * (lines.cut || 0)); // even lines read better; a word cut in two reads worst
    if (!best || score > best.score + 1e-6) best = { score, px, lines, m, high, gap };
  }
  if (!best) return null;
  const k = best.px / 100; let y = t + (H - best.high * k) / 2;
  const put = best.lines.map((s, i) => { const q = best.m[i], base = y + q.up * k; y += (q.up + q.down + best.gap) * k; return { s, x: l + (W - q.w * k) / 2 + q.left * k, y: base }; });
  return { px: best.px, put };
}

/** Paint `text` on a canvas the shape of the board. sign = { board:[w,h], area, tall, glow, ink, family, chars, paint } */
export function paint(cv, sign, text, wide) {
  const s = wide / sign.board[0]; cv.width = Math.max(1, Math.round(wide)); cv.height = Math.max(1, Math.round(sign.board[1] * s));
  const c = cv.getContext('2d'), lay = layout(c, sign.family, shown(sign.chars, text), sign.area, sign.tall);
  if (!lay) return null;
  c.setTransform(s, 0, 0, s, 0, 0); c.font = `${lay.px}px "${sign.family}"`; c.textBaseline = 'alphabetic';
  const all = () => { for (const q of lay.put) c.fillText(q.s, q.x, q.y); };
  if (sign.glow) {
    const rgb = sign.glow.join(','); c.fillStyle = `rgb(${rgb})`; c.shadowColor = `rgb(${rgb})`; // shadows ignore the transform, so scale them here
    for (const [r, a] of [[0.34, 0.75], [0.16, 0.8], [0.06, 1]]) { c.globalAlpha = a; c.shadowBlur = r * sign.tall * s; all(); }
    c.globalAlpha = 1; c.shadowBlur = 0.03 * sign.tall * s; c.fillStyle = `rgb(${sign.ink.join(',')})`; all();
  } else {
    // flakes are as big as they are on the sign, so small words are painted whole or they would not be readable
    c.fillStyle = `rgb(${sign.ink.join(',')})`; all(); c.globalCompositeOperation = lay.px * 0.7 > 0.62 * sign.tall ? 'source-in' : 'source-atop'; c.drawImage(sign.paint, 0, 0, sign.board[0], sign.board[1]);
  }
  return lay;
}

/**
 * Paint `text` and bend it onto the board, whose corners are `quad` in units of the output, `k` output pixels to a unit.
 * Done here pixel by pixel because WebKit draws a canvas with a perspective CSS transform in the wrong place.
 * -> { x, y, canvas } to be laid at x, y (in units), or null when there is nothing to paint.
 */
export function bend(sign, text, quad, k, canvas = document.createElement('canvas')) {
  const q = quad.map((p) => [p[0] * k, p[1] * k]), len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), board = bend.board ||= document.createElement('canvas');
  const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]), x0 = Math.floor(Math.min(...xs)), y0 = Math.floor(Math.min(...ys)), W = Math.max(1, Math.ceil(Math.max(...xs)) - x0), H = Math.max(1, Math.ceil(Math.max(...ys)) - y0);
  canvas.width = W; canvas.height = H; const at = { x: x0 / k, y: y0 / k, w: W / k, h: H / k, canvas };
  if (!paint(board, sign, text, Math.min(2400, 1.3 * Math.max(len(q[0], q[1]), len(q[3], q[2]))))) return at;
  const w = board.width, h = board.height, src = board.getContext('2d').getImageData(0, 0, w, h).data, m = homography(q, [[0, 0], [w, 0], [w, h], [0, h]]); if (!m) return at;
  const c = canvas.getContext('2d'), im = c.createImageData(W, H), d = im.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const X0 = x + x0 + 0.5, Y0 = y + y0 + 0.5, z = m[6] * X0 + m[7] * Y0 + 1, u = (m[0] * X0 + m[1] * Y0 + m[2]) / z - 0.5, v = (m[3] * X0 + m[4] * Y0 + m[5]) / z - 0.5, X = Math.floor(u), Y = Math.floor(v);
    if (X < 0 || Y < 0 || X >= w - 1 || Y >= h - 1) continue;
    const i = 4 * (Y * w + X), j = i + 4 * w, fx = u - X, fy = v - Y, a = (1 - fx) * (1 - fy) * src[i + 3], b = fx * (1 - fy) * src[i + 7], e = (1 - fx) * fy * src[j + 3], f = fx * fy * src[j + 7], t = a + b + e + f;
    if (!t) continue; const o = 4 * (y * W + x);
    for (let n = 0; n < 3; n++) d[o + n] = (a * src[i + n] + b * src[i + 4 + n] + e * src[j + n] + f * src[j + 4 + n]) / t;
    d[o + 3] = t;
  }
  c.putImageData(im, 0, 0); return at;
}
/** The same, laid over a photo shown `k` times its size: `canvas` is moved and sized to fit. */
export function lay(canvas, sign, text, k) {
  const r = bend(sign, text, sign.quad.map(([x, y]) => [x * k, y * k]), Math.min(3, devicePixelRatio), canvas);
  Object.assign(canvas.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
}
/** The repainted sign as one flat picture, at the photo's own size. */
export function picture(photo, patch, bare, sign, text) {
  const out = document.createElement('canvas'); out.width = photo.width; out.height = photo.height;
  const c = out.getContext('2d'), r = bend(sign, text, sign.quad, 1); c.drawImage(photo, 0, 0); c.drawImage(patch, bare.x, bare.y); c.drawImage(r.canvas, r.x, r.y); return out;
}
