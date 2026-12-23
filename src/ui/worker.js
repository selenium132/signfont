// All the slow work. The photo lives here and nowhere else.
import { findBoards, facing, readSign, build, toTTF, rebox, flatBox, tend, glimpse } from '../engine/index.js';
import { check } from '../engine/check.js';
import { broken } from '../engine/mend.js';
import { twoTone, strip, patch, paintMap } from '../engine/board.js';
import { pathOf } from '../engine/trace.js';
import { toWOFF2 } from './woff2.js';
let img, quad, scan, text, font;
const named = (name) => new Uint8Array(toTTF(font, name || 'My sign'));
/** Every character asked for, with its box, or null when it was not found. */
const state = () => {
  const want = [...text.replace(/\s+/g, '')], by = want.map(() => null);
  const odd = check(scan), seen = glimpse(scan), cut = new Set(broken(scan)); scan.letters.forEach((g, i) => { by[g.at] = { i, box: flatBox(scan, g), odd: odd.has(i), cut: odd.has(i) && cut.has(i), shape: seen[i] }; });
  return { letters: want.map((ch, at) => ({ ch, at, ...(by[at] || { box: null, out: scan.left.includes(at) }) })) };
};
/** A first guess worth showing: corners near square, a fair share of the photo. Otherwise a plain rectangle is less work to drag. */
const mid = (q, k, n) => { const c = (q[0][k] + q[1][k] + q[2][k] + q[3][k]) / 4 / n; return c > 0.2 && c < 0.8; };
const plain = (q) => mid(q, 0, img.width) && mid(q, 1, img.height) && q.every((p, i) => { const a = q[(i + 3) % 4], b = q[(i + 1) % 4], u = [a[0] - p[0], a[1] - p[1]], v = [b[0] - p[0], b[1] - p[1]]; return Math.abs((u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v))) < 0.36; }) && Math.abs((q[2][0] - q[0][0]) * (q[3][1] - q[1][1]) - (q[2][1] - q[0][1]) * (q[3][0] - q[1][0])) / 2 > 0.03 * img.width * img.height;
const jobs = {
  photo(m) { img = m.img; const b = findBoards(img)[0]; return { quad: b && plain(b.quad) ? b.quad : null }; },
  turned(m) { img = m.img; return {}; },
  read(m) {
    const way = facing(img, m.quad, m.text); scan = { ...readSign(img, way.quad, m.text), left: [] }; quad = scan.quad; text = scan.words || m.text;
    // when most of it looks wrong, ask about the words the way they were typed, not in the case that fitted least badly
    const typed = [...m.text.replace(/\s+/g, '')]; if (check(scan, false).size * 2 >= typed.length) { text = m.text; scan.letters = scan.letters.map((g) => ({ ...g, ch: typed[g.at], cost: 1 })); }
    const { width, height, data } = scan.flat, copy = data.slice();
    return scan.field ? { ...state(), hard: twoTone(scan), quad, turns: way.turns, flat: { width, height, data: copy } } : { letters: [], none: true, flat: { width, height, data: copy } };
  },
  rebox(m) {
    let i = scan.letters.findIndex((g) => g.at === m.at); const isNew = i < 0; if (isNew) i = scan.letters.length;
    let next = rebox(scan, i, m.box, m.ch); if (!next) return { empty: true, ...state() };
    next = tend(next, i);
    next.letters[i].at = m.at; next.letters.sort((a, b) => a.at - b.at); next.left = scan.left.filter((at) => at !== m.at); scan = next; return state();
  },
  /** A person looked at a questioned box, or at a letter that was not found: it is right after all, or the font does without it. */
  settle(m) {
    scan = { ...scan, letters: m.keep ? scan.letters.map((g) => (g.at === m.at ? { ...g, byHand: true } : g)) : scan.letters.filter((g) => g.at !== m.at), left: m.keep ? scan.left : [...new Set([...scan.left, m.at])] };
    return state();
  },
  build() {
    const f = build(scan); if (!Object.keys(f.glyph).length) return { none: true };
    font = f;
    const b = strip(scan), p = patch(img, quad, b), how = { sign: '', parts: '', pen: '' }; for (const g of Object.values(f.glyph)) how[g.how] += g.ch;
    return { ttf: named(), how, glyphs: Object.fromEntries(Object.values(f.glyph).map((g) => [g.ch, [g.advance, pathOf(g.contours)]])), bare: p, paint: paintMap(b), board: [b.width, b.height], area: b.area, tall: b.tall, ink: b.ink, glow: b.glow };
  },
  async file(m) { const t = named(m.name); return { file: m.kind === 'woff2' ? await toWOFF2(t) : t }; },
  // for test/ui.mjs: can this worker reach the network?
  async reach(m) { try { await fetch(m.url); return { reached: true }; } catch (e) { return { reached: false, why: String(e) }; } },
};
onmessage = async ({ data: m }) => { try { postMessage({ id: m.id, ...(await jobs[m.job](m)) }); } catch (e) { postMessage({ id: m.id, error: String((e && e.stack) || e) }); } };
