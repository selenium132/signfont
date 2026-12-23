// Finding a letter and finding the right letter are different things: asked for HELLO, the reader always brings back
// the five shapes that fit least badly. This says which boxes a person should look at before a font is made from them.
// The limits come from 24 photographs read correctly (361 letters) and 33 photographs read with words that are not on them
// (test/doubt.mjs).
import { judgeShape, isCJK } from './segment.js';
import { broken } from './mend.js';
import { lacks } from './regain.js';

// shapes that one coarse look cannot tell apart, so the other one being nearer means nothing
const ALIKE = ['Il1i!ftrj/', 'oO0QeCcGD', 'sS58', 'zZ27', 'uUvVyY', 'B8', 'gq9', 'G6', 'HNMnmh'];
const alike = (a, b) => a.toLowerCase() === b.toLowerCase() || ALIKE.some((s) => s.includes(a) && s.includes(b));
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];

/** Does the shape in this box look like the character it is meant to be? */
export function shapeDoubt(g) {
  if (isCJK(g.ch) || !/[A-Za-z0-9!?&]/.test(g.ch)) return false; // no drawings to compare with
  const { own, other, as } = judgeShape(g.m, g.ch);
  return own > 0.5 || (own > 0.4 && own - other > 0.15 && !alike(g.ch, as));
}

/**
 * Capitals and figures that stop short of the line the rest of their row keeps, and do not look like themselves either:
 * an A without its feet. `strict` leaves out the ones that are only a little short.
 */
export function cutShort(scan, strict = true) {
  const rows = {}, full = (g) => /[A-Z0-9]/.test(g.ch) && g.ch !== 'Q', out = [];
  scan.letters.forEach((g, i) => { if (full(g)) (rows[g.m.r] ||= []).push(i); });
  for (const r of Object.values(rows)) {
    if (r.length < 3) continue;
    const hs = r.map((i) => scan.letters[i].m.h), usual = med(hs);
    r.forEach((i, k) => { const g = scan.letters[i], own = judgeShape(g.m, g.ch).own; if (hs[k] < (strict ? 0.9 : 0.94) * usual && own > (strict ? 0.24 : 0.18)) out.push(i); });
  }
  return out;
}
/** Letters whose paint runs into the edge of the flattened board: the frame probably cut them. */
export function atEdge({ flat, letters, room = 0, shear = 0 }) {
  const W = flat.width, H = flat.height, out = [];
  letters.forEach(({ m }, i) => {
    let n = 0; const near = (x, y) => { const X = m.x0 + x - room + shear * (H - 1 - m.y0 - y), Y = m.y0 + y; return X <= 1 || Y <= 1 || X >= W - 2 || Y >= H - 2; };
    if (!(m.y0 <= 1 || m.y0 + m.h >= H - 1 || near(0, m.h - 1) || near(m.w - 1, 0) || near(0, 0) || near(m.w - 1, m.h - 1))) return;
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.data[y * m.w + x] && near(x, y)) n++;
    if (n > 2) out.push(i);
  });
  return out;
}

/** Mean paint colour in the middle of each letter, from the flattened photo. */
function colours(scan) {
  const { flat, letters, room = 0, shear = 0 } = scan, W = flat.width, H = flat.height;
  return letters.map(({ m }) => {
    const s = [0, 0, 0]; let n = 0;
    for (let y = 1; y < m.h - 1; y++) for (let x = 1; x < m.w - 1; x++) {
      const k = y * m.w + x; if (!(m.data[k] && m.data[k - 1] && m.data[k + 1] && m.data[k - m.w] && m.data[k + m.w])) continue;
      const Y = m.y0 + y, X = Math.round(m.x0 + x - room + shear * (H - 1 - Y)); if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
      for (let c = 0; c < 3; c++) s[c] += flat.data[(Y * W + X) * 4 + c]; n++;
    }
    return n ? s.map((v) => v / n) : null;
  });
}

/** Indexes of the letters to look at again: the wrong shape, in strips, short of a stroke, or paint of quite another colour than the rest. */
export function check(scan, strips = true) {
  const { letters } = scan, odd = new Set();
  letters.forEach((g, i) => { if (!g.byHand && shapeDoubt(g)) odd.add(i); });
  for (const i of [...cutShort(scan), ...atEdge(scan), ...(strips ? broken(scan) : [])]) if (!letters[i].byHand) odd.add(i);
  if (strips) letters.forEach((g, i) => { if (!g.byHand && lacks(g) > 0.85) odd.add(i); }); // a stroke is gone: a t without its bar, an H in two posts
  const cs = colours(scan), ok = cs.filter(Boolean);
  if (ok.length > 3) {
    const mid = [0, 1, 2].map((k) => med(ok.map((c) => c[k]))), d = cs.map((c) => (c ? Math.hypot(c[0] - mid[0], c[1] - mid[1], c[2] - mid[2]) : 0)), usual = med(d);
    d.forEach((v, i) => { if (!letters[i].byHand && v > 3 * (usual + 12)) odd.add(i); });
  }
  return odd;
}
