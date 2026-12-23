// Photo -> font. The whole path, in the order it happens.
import { shrink, blur, clamp, components } from './img.js';
import { findBoard, findBoards, flatten, project } from './quad.js';
import { findLetters, isCJK, judgeShape } from './segment.js';
import { check, atEdge, cutShort } from './check.js';
import { mend, handBack } from './mend.js';
import { regain, shed, lacks } from './regain.js';
import { fitPen, draw, bridged, findBridge, findNick, inkBox, DEFAULT_PEN, resizeMask } from './pen.js';
import { buildParts, R } from './parts.js';
import { trace, pathOf } from './trace.js';
import { addMarks, MARKED, MONEY } from './marks.js';
import { writeTTF } from './ttf.js';
import { SKELETON, UPPER, DIGITS, LOWER, PUNCT } from './skeleton.js';

export { findBoard, findBoards, flatten, shrink, isCJK, mend, handBack };
const zone = (c) => (SKELETON[c] ? SKELETON[c].z : 'cap');
export const CAP = 700, UPM = 1000;
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };

/** Step 1: of the likely boards, the one whose lettering reads best. Judged on small copies. */
export function chooseBoard(img, text) {
  const boards = findBoards(img), seen = [];
  const judge = (b, lean) => {
    const r = findLetters(b.small ||= flatten(img, b.quad, 420), text, { lean });
    seen.push({ ...b, cost: (r ? r.cost : 2) - 0.12 * b.score, raw: r ? r.cost : 2, only: r ? r.tried.slice(0, 3) : null });
    return r && text && r.cost < 0.1;
  };
  const order = () => seen.sort((a, b) => a.cost - b.cost);
  if (!boards.some((b) => judge(b, false)) && order()[0].raw > 0.24) for (const b of boards.slice(0, 3)) judge(b, true);
  const { small, ...best } = order()[0];
  return { ...best, boards };
}

/** Step 2-3: flatten the board, find the letters. `text` is what the sign says, if known. */
export function read(img, quad, text, { only, size, lean } = {}) {
  const flat = flatten(img, quad, size);
  const r = findLetters(flat, text, { only, lean });
  if (!r) return { flat, letters: [], text: '' };
  return { flat, letters: r.got, text: r.got.map((g) => g.ch).join(''), cost: r.cost, missing: r.missing, words: r.words, how: r.hyp.name, field: r.hyp.field, lay: r.lay, vertical: r.vertical, tried: r.tried, shear: r.shear, room: r.room };
}
/**
 * Which way up is the lettering? Read a small copy as given, and unless that goes well, on its side and on its head too.
 * Returns the corners starting from the lettering's own top left. The given way wins unless another is clearly better.
 */
export function facing(img, quad, text) {
  if ([...text].some(isCJK)) return { quad, turns: 0 }; // these may be set in columns, so a tall board says nothing
  const plain = text.replace(/\s/g, '').length, at = (n) => [0, 1, 2, 3].map((i) => quad[(i + n) % 4]);
  const cost = (n) => { const r = findLetters(flatten(img, at(n), 420), text, { lean: false }); return r ? r.cost + r.missing / plain : 3; };
  const c = [cost(0)]; if (c[0] < 0.2) return { quad, turns: 0, costs: c };
  for (const n of [1, 2, 3]) c.push(cost(n));
  const best = c.indexOf(Math.min(...c)), gain = c[best] / c[0], turns = gain < 0.6 || (gain < 0.85 && c[best] < 0.5) ? best : 0; // words that are not on the sign fit no way up
  return { quad: at(turns), turns, costs: c };
}
/** The same frame with a margin of `by` times its height (or width, if that is less) added on every side. */
export function widen(quad, by) {
  const d = (a, b) => Math.hypot(quad[a][0] - quad[b][0], quad[a][1] - quad[b][1]), w = (d(0, 1) + d(3, 2)) / 2, h = (d(0, 3) + d(1, 2)) / 2, m = by * Math.min(w, h), u = m / w, v = m / h;
  const mix = (x, y) => [0, 1].map((k) => (quad[0][k] * (1 - x) + quad[1][k] * x) * (1 - y) + (quad[3][k] * (1 - x) + quad[2][k] * x) * y);
  return [mix(-u, -v), mix(1 + u, -v), mix(1 + u, 1 + v), mix(-u, 1 + v)];
}
/**
 * Read a frame that a person drew. A frame drawn close to the words leaves no board round the letters, or cuts them, and then
 * the holes in O and B read as the paint. So unless the reading is clean, look again with a margin, and keep whichever
 * frame fits the typed words best. The scan carries the frame it was read from, and cuts across its letters are closed.
 */
export const readSign = (img, quad, text) => tend(readFrame(img, quad, text));
/** What a letter is made of, set right once it is known which letter it is: what is not its own goes, what was missed comes back, cuts are closed. */
export const tend = (scan, only) => shed(mend(regain(shed(scan, only), only), only), only);
/** The slow half of it: which frame, which rule for telling paint from board, which piece is which letter. */
export function readFrame(img, quad, text) {
  const n = Math.max(1, text.replace(/\s/g, '').length), judge = (s) => {
    if (!s.field) return { s, score: 9 };
    const cut = new Set([...atEdge(s), ...cutShort(s, false)]).size, odd = check(s, false).size;
    return { s, score: s.cost + (0.4 * cut + 0.4 * odd) / n, clean: !cut && !s.missing && odd <= 0.1 * n && s.cost < 0.24 };
  };
  const at = (by, o) => { const q = by ? widen(quad, by) : quad; return judge({ ...read(img, q, text, o), quad: q, margin: by }); };
  let best = at(0); if (best.clean) return best.s;
  // the wider frames are compared on smaller copies, and the likeliest one or two are read in full
  const small = [0.08, 0.18, 0.34].map((by) => at(by, { size: 560, lean: false })).sort((a, b) => a.score - b.score);
  for (const { s } of small.slice(0, 2)) {
    const r = at(s.margin, { only: s.tried?.slice(0, 4) }); if (r.score < best.score) best = r;
    if (best.clean) break;
  }
  return best.s;
}
/** A found letter's box as four corners in the photo. */
export function boxOf(scan, g) {
  const { m } = g, { H, height } = scan.flat, back = (x, y) => project(H, x - (scan.room || 0) + (scan.shear || 0) * (height - 1 - y), y);
  const x0 = m.x0, x1 = m.x0 + m.w, y0 = m.y0, y1 = m.y0 + m.h;
  return [back(x0, y0), back(x1, y0), back(x1, y1), back(x0, y1)];
}

/** How far the stems lean, as run over rise: the shear that makes columns of ink most distinct. */
function lean(ms) {
  let best = -1, at = 0, flatQ = 0;
  for (let s = -0.42; s <= 0.4201; s += 0.02) {
    let q = 0;
    for (const m of ms) {
      const off = Math.ceil(0.42 * m.h), b = new Float32Array(m.w + 2 * off + 2);
      for (let y = 0; y < m.h; y += 2) { const d = off - s * (m.h - 1 - y); for (let x = 0; x < m.w; x++) if (m.data[y * m.w + x]) b[Math.round(x + d)]++; }
      let e = 0;
      for (const v of b) e += v * v;
      q += e / (m.h * m.h * m.h);
    }
    if (Math.abs(s) < 0.005) flatQ = q;
    if (q > best) { best = q; at = s; }
  }
  return Math.abs(at) < 0.045 || best < 1.12 * flatQ ? 0 : at; // upright unless the sign clearly leans
}

/** Where each row of letters stands, how tall its capitals are, and how far the letters lean. */
function rowsOf(scan, letters) {
  const latin = letters.filter((g) => SKELETON[g.ch]);
  // baseline and cap height per line. A straight line through the feet also absorbs leftover tilt.
  const lines = {};
  for (const g of letters) (lines[g.m.r] ||= []).push(g);
  const L = {};
  for (const [r, gs] of Object.entries(lines)) {
    const feet = gs.filter((g) => !isCJK(g.ch) && !zone(g.ch).includes('d') && !"-',".includes(g.ch));
    const base = fitLine((feet.length ? feet : gs).map((g) => [g.m.x0 + g.m.w / 2, g.m.y0 + g.m.h]));
    const at = (x) => base[0] + base[1] * x;
    const hgt = (g) => at(g.m.x0 + g.m.w / 2) - g.m.y0;
    const caps = gs.filter((g) => zone(g.ch) === 'cap').map(hgt), asc = gs.filter((g) => zone(g.ch) === 'a' && g.ch !== 't' && g.ch !== 'i').map(hgt), xs = gs.filter((g) => 'x' === zone(g.ch) || 'gpqy'.includes(g.ch)).map(hgt);
    const cap = caps.length ? med(caps) : asc.length ? med(asc) / 1.03 : xs.length ? med(xs) / 0.7 : med(gs.map((g) => Math.max(g.m.h, g.m.w)));
    L[r] = { at, cap, xh: xs.length ? med(xs) / cap : null, desc: gs.filter((g) => 'gpqy'.includes(g.ch)).map((g) => (g.m.y0 + g.m.h - at(g.m.x0 + g.m.w / 2)) / cap) };
  }
  const rest = latin.length ? lean(latin.filter((g) => !'OCSGQocse0368'.includes(g.ch)).map((g) => g.m).concat(latin.length < 2 ? latin.map((g) => g.m) : [])) : 0;

  const slant = rest + (scan.shear || 0);
  return { L, rest, slant };
}
/** The outline each letter will have in the font, before the font is made: [{ d, w, y0, y1 }] or null, in the order of scan.letters. */
export function glimpse(scan) {
  const { field, lay } = scan, letters = handBack(scan.letters), { L, rest, slant } = rowsOf(scan, letters);
  return letters.map((g) => {
    const l = L[g.m.r], cjk = isCJK(g.ch); if (!(l.cap > 6)) return null;
    const m = lift(g, field, lay, l, cjk ? 0 : rest, cjk), c = trace(m, R, CAP, m.y1, { slant: cjk ? 0 : slant }), p = c.flat(); if (!p.length) return null;
    const x = p.map((q) => q.x), y = p.map((q) => q.y); return { d: pathOf(c), box: [Math.min(...x), -Math.max(...y), Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)] };
  });
}

/** Step 4-6: letters -> pen, missing letters, outlines. */
export function build(scan, { family = 'Signfont', complete = true, parts = true, lower, masks } = {}) {
  const { field, lay } = scan, letters = handBack(scan.letters);
  const latin = letters.filter((g) => SKELETON[g.ch]);

  const { L, rest, slant } = rowsOf(scan, letters);

  // upright soft masks at a common size, kept with the pixels they came from
  const known = {}, origin = {}, stray = [];
  for (const g of latin) { const l = L[g.m.r], y0 = (l.at(g.m.x0 + g.m.w / 2) - g.m.y0 - g.m.h) / l.cap; if (!zone(g.ch).includes('d')) stray.push(Math.abs(y0)); if (zone(g.ch) === 'cap') stray.push(Math.abs(y0 + g.m.h / l.cap - 1)); }
  const worth = (g) => g.cost + (g.mended || 0); // of two of the same letter, the one that reads best and needed the least mending
  for (const g of [...letters].sort((a, b) => worth(b) - worth(a))) {
    const l = L[g.m.r];
    if (!(l.cap > 6)) continue;
    const cjk = isCJK(g.ch);
    known[g.ch] = lift(g, field, lay, l, cjk ? 0 : rest, cjk);
    origin[g.ch] = g;
  }
  const xhs = Object.values(L).map((l) => l.xh).filter(Boolean), ds = Object.values(L).flatMap((l) => l.desc);
  const start = { ...DEFAULT_PEN };
  if (xhs.length) start.xh = clamp(med(xhs), 0.45, 0.9);
  if (ds.length) start.desc = clamp(med(ds), 0.12, 0.45);
  Object.assign(start, findBridge(known, R), findNick(known, R));
  const fitted = fitPen(Object.entries(known).filter(([c]) => SKELETON[c]).map(([ch, m]) => ({ ch, mask: m, H: R })), start);
  const pen = { ...fitted.pen, neat: true }; // fitted with plain joints, drawn with finished ones
  if (pen.bridge && pen.stemAt) pen.stem = pen.stemAt / pen.v;
  const jit = stray.length > 2 ? stray.reduce((a, b) => a + b, 0) / stray.length : 0;
  for (const ch in known) if (SKELETON[ch]) known[ch] = heal(ch, known[ch], pen);
  if (jit > 0.012) pen.wob = Math.min(0.012, jit * 0.45);

  // letters we have, then letters built from their parts, then letters drawn with the fitted pen
  const glyph = {}, kept = {};
  const put = (ch, mask, how, from = []) => {
    if (masks) kept[ch] = mask;
    const cap = CAP, cj = isCJK(ch);
    const contours = trace(mask, R, cap, mask.y1, { slant: cj ? 0 : slant });
    if (!contours.length) return;
    const xs = contours.flat().map((p) => p.x);
    glyph[ch] = { ch, how, from, contours, x0: Math.min(...xs), x1: Math.max(...xs), w: (mask.w / R) * cap };
  };
  for (const [ch, m] of Object.entries(known)) put(ch, m, 'sign');
  const anyLatin = latin.length > 0;
  const wantLower = lower ?? latin.some((g) => /[a-z]/.test(g.ch));
  if (complete && anyLatin) {
    const made = parts ? buildParts(known, pen) : {};
    for (const [ch, { mask, from }] of Object.entries(made)) if ((wantLower || !/[a-z]/.test(ch)) && !(pen.serif && 'BPREFL'.includes(ch)) && !(ch === 'm' && jit > 0.012) && !barless(ch, mask)) put(ch, soften(bridged(ch, mask, pen, R), 'CGJOQSU035689bcdeopqsu'.includes(ch)), 'parts', from);
    for (const ch of UPPER + DIGITS + PUNCT + MONEY + (wantLower ? LOWER : '')) if (!glyph[ch]) { const k = { '%': 0.6, '@': 0.6, '“': 0.6, '”': 0.6, $: 0.75, '€': 0.52, '¥': 0.5, '£': 0.85 }[ch];
      const bow = '()'.includes(ch) && { ...pen, v: pen.v * 0.8, wob: 0 }; // a bracket in a narrow, heavy hand needs room to bend, or it is a bar
      const d = bow ? draw(ch, bow, R, { m: 2, width: Math.max(inkBox(ch, bow).w, bow.v + 0.19) }) : draw(ch, k && pen.v > 0.1 ? { ...pen, v: Math.max(0.1, pen.v * k), h: Math.max(0.09, pen.h * k), wob: 0 } : pen, R, { m: 2 }); // several strokes in one letter's room: a finer pen
      put(ch, { ...d, y1: d.y1 + 2 / R }, 'pen'); }
    addMarks(glyph, pen, CAP, slant);
  }
  return finish({ glyph, pen, jit, masks: kept, fit: fitted.fit, perLetter: fitted.perLetter, slant, known, origin, family, wantLower, spacing: spacing(letters, L, pen) });
}

/** An f or t built from parts that came without its bar: the pen draws that one instead. */
const barless = (ch, m) => /[ft]/.test(ch) && lacks({ ch, m: { w: m.w, h: m.h, data: m.data.map((v) => (v > 0.5 ? 1 : 0)) } }) > 0.85;

/** Resample one letter from the photo field into the common upright frame. */
function lift(g, field, lay, l, slant, cjk) {
  const { m } = g, W = lay.w, H = lay.h;
  const pad = 2, k = l.cap / R; // photo pixels per mask pixel
  const cx = m.x0 + m.w / 2, base = l.at(cx);
  let y1 = (base - m.y0) / l.cap, y0 = (base - m.y0 - m.h) / l.cap;
  // snap small wobble to the lines so rows of letters sit level
  if (!cjk) { if (Math.abs(y0) < 0.05) y0 = 0; const t = [1, l.xh].find((q) => q && Math.abs(y1 - q) < 0.06); if (t) y1 = t; }
  const sx0 = m.x0 - Math.max(0, slant) * (base - m.y0), sx1 = m.x0 + m.w - Math.min(0, slant) * (base - m.y0) + Math.max(0, slant) * Math.max(0, -(base - m.y0 - m.h));
  const w = Math.ceil((sx1 - sx0) / k), h = Math.max(1, Math.round((y1 - y0) * R));
  const ky = m.h / h;
  // this letter only: other ink nearby is pushed down
  const keep = new Uint8Array(W * H);
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.data[y * m.w + x]) {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = x + m.x0 + dx, Y = y + m.y0 + dy; if (X >= 0 && Y >= 0 && X < W && Y < H) keep[Y * W + X] = 1; }
  }
  let scale = 0, n = 0;
  for (let i = 0; i < field.length; i += 3) if (keep[i] && field[i] > 0) { scale += field[i]; n++; }
  scale = (scale / (n || 1)) * 0.9 || 1;
  const get = (x, y) => { if (x < m.clipX[0] || x >= m.clipX[1] || x < 0 || y < 0 || x >= W || y >= H) return -1; const o = y * W + x; return keep[o] ? clamp(field[o] / scale, -1, 1) : -1; };
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const py = m.y0 + (y + 0.5) * ky - 0.5, rise = base - py;
    for (let x = 0; x < w; x++) {
      const px = sx0 + (x + 0.5) * k + slant * rise - 0.5;
      const ix = Math.floor(px), iy = Math.floor(py), fx = px - ix, fy = py - iy;
      const v = (get(ix, iy) * (1 - fx) + get(ix + 1, iy) * fx) * (1 - fy) + (get(ix, iy + 1) * (1 - fx) + get(ix + 1, iy + 1) * fx) * fy;
      out[y * w + x] = clamp(v * 0.5 + 0.5, 0, 1);
    }
  }
  // a gentle blur sized to the photo's own pixels removes the staircase, not the shape
  const s = clamp(0.55 / k, 1, 5);
  const soft = trimX({ w, h, y0, y1, data: blurPad(out, w, h, s) });
  soft.pad = pad;
  return soft;
}
function blurPad(d, w, h, s) { // edges are ink edges: blur with empty margins, then crop back
  const p = Math.ceil(s * 3), W = w + 2 * p, H = h + 2 * p, a = new Float32Array(W * H);
  for (let y = 0; y < h; y++) a.set(d.subarray(y * w, (y + 1) * w), (y + p) * W + p);
  // repeat the top and bottom rows outward so flat feet stay on the line
  for (let y = 0; y < p; y++) { a.set(a.subarray(p * W, (p + 1) * W), y * W); a.set(a.subarray((p + h - 1) * W, (p + h) * W), (p + h + y) * W); }
  const b = blur(a, W, H, s), o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) o.set(b.subarray((y + p) * W + p, (y + p) * W + p + w), y * w);
  return o;
}
function trimX(m) {
  let a = m.w, b = -1;
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.data[y * m.w + x] > 0.5) { if (x < a) a = x; if (x > b) b = x; }
  if (b < 0) return m;
  const w = b - a + 1, d = new Float32Array(w * m.h);
  for (let y = 0; y < m.h; y++) d.set(m.data.subarray(y * m.w + a, y * m.w + b + 1), y * w);
  return { ...m, w, data: d };
}
/**
 * Fill flaked paint. The fitted pen says where the middle of a stroke runs; a hole there, closed in by ink
 * on most sides, is damage. Anything else is left exactly as the sign has it.
 */
function heal(ch, m, pen) {
  const d = draw(ch, { ...pen, wob: 0 }, R, { width: m.w / R }), p = resizeMask(d, m.w, m.h), n = m.w * m.h;
  let i = 0, u = 0;
  for (let k = 0; k < n; k++) { i += Math.min(p[k], m.data[k]); u += Math.max(p[k], m.data[k]); }
  if (i / u < 0.62) return m;
  const core = blurPad(p, m.w, m.h, Math.max(1, 0.12 * pen.v * R)), hole = new Uint8Array(n);
  for (let k = 0; k < n; k++) hole[k] = core[k] > 0.8 && m.data[k] < 0.5 ? 1 : 0;
  const { lab, comps } = components(hole, m.w, m.h), edge = comps.map(() => [0, 0]);
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) { const l = lab[y * m.w + x]; if (!l) continue; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= m.w || Y >= m.h) { edge[l - 1][1]++; continue; } const q = Y * m.w + X; if (!lab[q]) edge[l - 1][m.data[q] >= 0.5 ? 0 : 1]++; } }
  const data = m.data.slice(); let any = false;
  for (let k = 0; k < n; k++) if (lab[k]) { const [ink, open] = edge[lab[k] - 1]; if (ink > 0.45 * (ink + open)) { data[k] = 1; any = true; } }
  let add = 0, ink = 0; for (let k = 0; k < n; k++) { ink += m.data[k]; add += data[k] - m.data[k]; }
  if (!any || add > 0.14 * ink) return m; // that much missing means the pen has the wrong idea, not the paint
  const { comps: air } = components(Uint8Array.from({ length: (m.w + 2) * (m.h + 2) }, (_, k) => { const x = (k % (m.w + 2)) - 1, y = Math.floor(k / (m.w + 2)) - 1; return x < 0 || y < 0 || x >= m.w || y >= m.h || data[y * m.w + x] < 0.5 ? 1 : 0; }), m.w + 2, m.h + 2);
  const eyes = air.filter((c) => c.area > 0.002 * n).length - 1;
  if (!pen.bridge && eyes > (/[B8&]/.test(ch) ? 2 : /[ADOPQR0469abdegopq]/.test(ch) ? 1 : 0)) return m; // it would close a letter that is open
  // the fill stops short of the edges, so close what is left of the notch without touching real corners
  const s = 0.1 * pen.v * R, grown = blurPad(data, m.w, m.h, s);
  for (let k = 0; k < n; k++) if (p[k] > 0.5 && grown[k] > 0.42 && data[k] < 1) data[k] = Math.max(data[k], 0.9);
  return { ...m, data: blurPad(data, m.w, m.h, 1.2) };
}
const soften = (m, round) => ({ ...m, data: round ? m.data : blurPad(m.data, m.w, m.h, 1.6) });

function fitLine(p) {
  if (p.length < 3) return [med(p.map((q) => q[1])), 0];
  const slopes = [];
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) if (Math.abs(p[i][0] - p[j][0]) > 4) slopes.push((p[j][1] - p[i][1]) / (p[j][0] - p[i][0]));
  const s = Math.abs(med(slopes)) < 0.15 ? med(slopes) : 0;
  return [med(p.map((q) => q[1] - s * q[0])), s];
}

/** The gap the sign painter left between letters, as a share of cap height. */
function spacing(letters, L, pen) {
  const g = [];
  for (let i = 1; i < letters.length; i++) {
    const a = letters[i - 1], b = letters[i];
    if (a.m.r !== b.m.r || isCJK(a.ch)) continue;
    const straight = (c) => !'AVWYTLJOCGQSPFac'.includes(c);
    const d = (b.m.x0 - a.m.x0 - a.m.w) / L[a.m.r].cap;
    if (d < 0.6) g.push(d + (straight(a.ch) ? 0 : 0.03) + (straight(b.ch) ? 0 : 0.03));
  }
  const guess = 0.1 + (0.2 - pen.v) * 0.35;
  return clamp(g.length ? med(g) : guess, 0.065, 0.3);
}

function finish(f) {
  const { glyph, slant } = f;
  const gap = f.spacing * CAP;
  // side bearings by shape: straight sides get the full half-gap, round and open sides less
  const less = (c, side) => {
    if (isCJK(c)) return 1;
    if ('OCGQ0689ocedq'.includes(c) && side === 'l') return 0.6;
    if ('ODQ0689opbB3S5s'.includes(c) && side === 'r') return 0.6;
    if ('AVWXYTJvwxy47'.includes(c)) return 0.35;
    if ('LFKRPZrkzECG2'.includes(c) && side === 'r') return 0.6;
    return 1;
  };
  for (const g of Object.values(glyph)) {
    const l = (gap / 2) * less(g.ch, 'l'), r = (gap / 2) * less(g.ch, 'r');
    // for leaning letters, bearings are measured on the upright form
    const shift = isCJK(g.ch) ? Math.max(l, (UPM * 0.92 - g.w) / 2) : l;
    const min = slant ? 0 : g.x0;
    for (const c of g.contours) for (const p of c) { p.x = Math.round(p.x - min + shift); if (p.cx !== undefined) p.cx = Math.round(p.cx - min + shift); }
    g.advance = Math.round(isCJK(g.ch) ? Math.max(UPM * 0.92, g.w + 2 * l) : g.w + l + r);
    delete g.x0; delete g.x1; delete g.w;
  }
  return { ...f, space: Math.round(CAP * 0.3 + gap), kern: kernPairs(glyph, gap) };
}

/** Even out the worst holes (AV, LT, TA …) by comparing the nearest ink row by row. */
function kernPairs(glyph, gap) {
  const N = 20, prof = {};
  for (const g of Object.values(glyph)) {
    if (isCJK(g.ch) || !/[A-Za-z0-9]/.test(g.ch)) continue;
    const l = new Float32Array(N).fill(1e4), r = new Float32Array(N).fill(1e4);
    for (const c of g.contours) for (let i = 0; i < c.length; i++) {
      const a = c[i], b = c[(i + 1) % c.length], n = 10;
      for (let t = 0; t <= n; t++) {
        const u = t / n, q = b.cx !== undefined && i + 1 < c.length;
        const x = q ? (1 - u) ** 2 * a.x + 2 * u * (1 - u) * b.cx + u * u * b.x : a.x + (b.x - a.x) * u, y = q ? (1 - u) ** 2 * a.y + 2 * u * (1 - u) * b.cy + u * u * b.y : a.y + (b.y - a.y) * u;
        const k = Math.floor((y / CAP) * N);
        if (k < 0 || k >= N) continue;
        l[k] = Math.min(l[k], x); r[k] = Math.min(r[k], g.advance - x);
      }
    }
    prof[g.ch] = { l, r };
  }
  const out = {}, E = CAP * 0.28;
  for (const [a, A] of Object.entries(prof)) for (const [b, B] of Object.entries(prof)) {
    if (/\d/.test(a) || /\d/.test(b) || (/[a-z]/.test(a) && /[A-Z]/.test(b))) continue;
    let s = 0, min = 1e4;
    for (let k = 0; k < N; k++) { const d = Math.min(A.r[k], 1e3) + Math.min(B.l[k], 1e3); s += Math.min(d, E); min = Math.min(min, d); }
    const v = -Math.round(Math.min((s / N - gap * 1.25) * 0.55, min - gap * 0.45, CAP * 0.16) / 5) * 5;
    const least = gap * 0.75; // no pair comes closer than this, or heavy letters run into each other
    if (min + v < least && min < 1e3) { const w = Math.ceil((least - min) / 5) * 5; if (Math.abs(w) > 4) out[a + b] = w; } else if (v < -12) out[a + b] = v;
  }
  // a marked letter keeps the distances of the letter under the mark
  const by = {}; for (const [ch, base] of MARKED) if (glyph[ch] && glyph[base]) (by[base] ||= []).push(ch);
  for (const [p, v] of Object.entries(out)) { const [a, b] = p; for (const c of by[a] || []) out[c + b] = v; for (const c of by[b] || []) if (v > -0.12 * CAP || !/[TVWYF]/.test(a)) out[a + c] = v; }
  return out;
}

/** Step 7: a real font file. */
export function toTTF(f, family = f.family) {
  const list = [{ name: '.notdef', advance: 560, contours: [[{ x: 60, y: 0 }, { x: 60, y: 700 }, { x: 500, y: 700 }, { x: 500, y: 0 }], [{ x: 120, y: 60 }, { x: 440, y: 60 }, { x: 440, y: 640 }, { x: 120, y: 640 }]] }, { name: 'space', codes: [32, 160], advance: f.space, contours: [] }];
  const index = {};
  const chars = Object.keys(f.glyph).sort((a, b) => a.codePointAt(0) - b.codePointAt(0));
  for (const ch of chars) {
    const g = f.glyph[ch], codes = [ch.codePointAt(0)];
    // a sign that only has capitals answers lower-case typing with capitals, and the other way round
    const alt = ch.toLowerCase() === ch ? ch.toUpperCase() : ch.toLowerCase();
    if (alt !== ch && alt.length === 1 && !f.glyph[alt]) codes.push(alt.codePointAt(0));
    if (ch === "'" && !f.glyph['’']) codes.push(0x2019);
    index[ch] = list.length;
    list.push({ name: ch, codes, advance: g.advance, contours: orient(g.contours) });
  }
  // a visible stand-in for characters this font does not have, so nothing is silently dropped or borrowed
  list.push({ name: 'missing', codes: [0x25a1], advance: 640, contours: orient([[{ x: 60, y: 0 }, { x: 580, y: 0 }, { x: 580, y: 700 }, { x: 60, y: 700 }], [{ x: 95, y: 35 }, { x: 95, y: 665 }, { x: 545, y: 665 }, { x: 545, y: 35 }]]) });
  const kern = Object.entries(f.kern || {}).map(([p, v]) => [index[p[0]], index[p[1]], v]).filter((k) => k[0] && k[1]);
  const hi = Math.max(900, ...list.flatMap((g) => g.contours.flat().map((p) => p.y))), lo = Math.min(-250, ...list.flatMap((g) => g.contours.flat().map((p) => p.y)));
  return writeTTF({ family, upm: UPM, ascent: Math.ceil(hi), descent: Math.floor(lo), capHeight: CAP, xHeight: Math.round(CAP * (f.pen.xh || 0.7)), italic: f.slant ? (Math.atan(f.slant) * 180) / Math.PI : 0, weight: clamp(Math.round(f.pen.v * 25) * 100, 100, 900), glyphs: list, kern });
}
/** TrueType wants outer loops clockwise. Loops come out of the tracer consistent, so check the largest. */
function orient(cs) {
  const ar = (c) => c.reduce((s, a, i) => { const b = c[(i + 1) % c.length]; return s + a.x * b.y - b.x * a.y; }, 0);
  const big = cs.reduce((m, c) => (Math.abs(ar(c)) > Math.abs(ar(m)) ? c : m), cs[0]);
  if (ar(big) < 0) return cs;
  return cs.map((c) => {
    const pts = c.map((s) => [s.x, s.y]), n = c.length, out = [{ x: pts[n - 1][0], y: pts[n - 1][1] }];
    for (let i = n - 1; i > 0; i--) { const s = c[i], q = { x: pts[i - 1][0], y: pts[i - 1][1] }; if (s.cx !== undefined) { q.cx = s.cx; q.cy = s.cy; } out.push(q); }
    return out;
  });
}

/**
 * A person redrew the box round letter `i` (or named a new one, i = letters.length). Box is [x0,y0,x1,y1] on
 * the flattened board. The paint inside it becomes that letter; the way of telling paint from board is kept.
 */
export function rebox(scan, i, [x0, y0, x1, y1], ch) {
  const { field, lay, flat, room = 0, shear = 0 } = scan, W = lay.w, H = lay.h;
  const Y0 = clamp(Math.round(y0), 0, H - 2), Y1 = clamp(Math.round(y1), Y0 + 2, H), on = (x, y) => { const b = x + room - shear * (flat.height - 1 - y); return [Math.round(b), y]; };
  let a = W, b = -1, c = H, d = -1; const px = [];
  for (let y = Y0; y < Y1; y++) for (let x = Math.round(x0); x < x1; x++) { const [X] = on(x, y); if (X >= 0 && X < W && field[y * W + X] > 0) { px.push(X, y); if (X < a) a = X; if (X > b) b = X; if (y < c) c = y; if (y > d) d = y; } }
  if (px.length < 40) return null; // no paint in there
  const w = b - a + 1, h = d - c + 1, data = new Float32Array(w * h);
  for (let k = 0; k < px.length; k += 2) data[(px[k + 1] - c) * w + px[k] - a] = 1;
  // same line as the letter whose middle is nearest in height
  const mid = (c + d) / 2, others = scan.letters.filter((_, k) => k !== i), near = others.length ? others.reduce((p, q) => (Math.abs(q.m.y0 + q.m.h / 2 - mid) < Math.abs(p.m.y0 + p.m.h / 2 - mid) ? q : p)) : null;
  const r = near ? (Math.abs(near.m.y0 + near.m.h / 2 - mid) < 0.6 * Math.max(near.m.h, h) ? near.m.r : 90 + i) : 0;
  const old = scan.letters[i], letters = scan.letters.slice();
  letters[i] = { ...old, ch: ch ?? old.ch, cost: 0, byHand: true, m: { x0: a, y0: c, w, h, data, clipX: [a - 1, b + 2], clipY: [c, d + 1], line: near ? near.m.line : h, rel: 1, r } };
  return { ...scan, letters };
}
/** A letter's box on the flattened board, [x0,y0,x1,y1]. */
export function flatBox(scan, g) {
  const { m } = g, h = scan.flat.height, s = scan.shear || 0, back = (x, y) => x - (scan.room || 0) + s * (h - 1 - y), xs = [back(m.x0, m.y0), back(m.x0, m.y0 + m.h), back(m.x0 + m.w, m.y0), back(m.x0 + m.w, m.y0 + m.h)];
  return [Math.min(...xs), m.y0, Math.max(...xs), m.y0 + m.h];
}
