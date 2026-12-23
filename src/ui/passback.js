// Pass back: the painter redraws a letter on the page they were sent, the shop compares and takes it. Drawing only here;
// who may do what is decided in the database (migrations/20261223120100_pass_back.sql).
import { el } from './letters.js';
import { openFont, setLine, svg } from './glyph.js';
import { penOf, steady, ink, toShape } from './hand.js';

/** The sign's two colours, taken from its picture: the commonest one, and the commonest that stands clear of it. */
export async function coloursOf(jpeg) {
  const im = await createImageBitmap(new Blob([jpeg], { type: 'image/jpeg' })), w = 160, h = Math.max(1, Math.round((160 * im.height) / im.width));
  const c = el('canvas', { width: w, height: h }).getContext('2d', { willReadFrequently: true }); c.drawImage(im, 0, 0, w, h);
  const d = c.getImageData(0, 0, w, h).data, bins = new Map();
  for (let i = 0; i < d.length; i += 4) {
    const k = ((d[i] >> 5) << 6) | ((d[i + 1] >> 5) << 3) | (d[i + 2] >> 5), b = bins.get(k) || [0, 0, 0, 0];
    b[0]++; for (let j = 0; j < 3; j++) b[j + 1] += d[i + j]; bins.set(k, b);
  }
  const all = [...bins.values()].sort((a, b) => b[0] - a[0]).map(([n, ...rgb]) => rgb.map((v) => v / n)), hex = (q) => `#${q.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
  const light = (q) => { const [r, g, b] = q.map((v) => (v / 255) ** 2.2); return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05; }, clear = (a, b) => Math.max(light(a), light(b)) / Math.min(light(a), light(b));
  const other = all.slice(1).find((q) => clear(q, all[0]) > 3.5);
  return other ? { board: hex(all[0]), ink: hex(other) } : {};
}
export function dress(node, { board = '#1d1d1b', ink: paint = '#ffffff' }) { node.style.background = board; node.style.color = paint; return node; }

/** Words on a panel in the sign's colours, broken into the lines that let them stand largest. `swap` puts new letters in;
 * `other` is the swap of the panel it is compared with, so that both break and scale alike whatever the new letter's width. */
export function panel(font, text, colours, swap = {}, other = swap, label = text) {
  const words = text.split(' '), tries = [];
  for (let max = 1, longest = text.length; max <= Math.min(4, words.length); max++) {
    const lines = ['']; const limit = Math.ceil(longest / max) + (max > 1 ? 2 : 0);
    for (const w of words) if (lines.at(-1) && `${lines.at(-1)} ${w}`.length > limit) lines.push(w); else lines[lines.length - 1] = `${lines.at(-1)} ${w}`.trim();
    const set = lines.map((l) => setLine(font, l, swap)), wide = Math.max(...set.map((s) => s.wide), ...lines.map((l) => setLine(font, l, other).wide)), high = 700 + 940 * (set.length - 1);
    tries.push({ set, wide, high, size: Math.min(3.4 / (wide + 260), 1 / (high + 400)) });
  }
  const best = tries.reduce((a, b) => (b.size > a.size * 1.02 ? b : a)), box = dress(el('div', { className: 'panel-board' }), colours);
  const low = Math.max(200, 130 - Math.min(...[...text].map((c) => font.shape(c).box[1]))); // room under a p or a comma
  const g = svg('', [-130, -900, best.wide + 260, best.high + 200 + low], label), path = g.firstChild; path.remove();
  best.set.forEach((s, i) => { const p = path.cloneNode(); p.setAttribute('d', s.d); p.setAttribute('transform', `translate(${(best.wide - s.wide) / 2} ${940 * i})`); g.append(p); });
  box.append(g); return box;
}
/** Words that show the letter: the page's own if it is in them. */
export const wordsWith = (font, words, c) => ([...words].some((x) => font.same(x, c)) ? words : /[0-9]/.test(c) ? `OPEN ${c} TO ${c === '5' ? 6 : 5}` : `${words} ${c}`);

/** What the font looked like, letter by letter. A letter is a button when it may be redrawn. */
export function letterGrid(font, how, waiting, redraw) {
  const hand = how.hand || {}, all = [...how.sign, ...how.parts, ...how.pen, ...Object.keys(hand)], of = (c) => (hand[c] ? 'by-hand' : how.sign.includes(c) ? 'on-sign' : how.parts.includes(c) ? 'from-parts' : 'by-pen');
  const key = el('ul', { className: 'key' }), box = el('div', {}, key);
  for (const [n, c, t] of [[[...how.sign].length, 'on-sign', 'on the sign'], [[...how.parts].length, 'from-parts', 'built from those letters'], [[...how.pen].length, '', 'unmarked, drawn by the computer'], [Object.keys(hand).length, 'by-hand', 'redrawn by hand']]) if (n) key.append(el('li', {}, c ? el('i', { className: c }) : null, `${n} ${t}`));
  for (const re of [/[A-Z]/, /[a-z]/, /[0-9]/, /[^A-Za-z0-9]/]) {
    const row = all.filter((c) => re.test(c)).sort(); if (!row.length) continue;
    box.append(el('p', { className: 'row' }, ...row.map((c) => {
      const s = font.shape(c), pic = svg(setLine(font, c).d, [-20, -820, s.adv + 40, 1080]); pic.setAttribute('class', 'g');
      const says = waiting.has(c) ? 'waiting' : hand[c] || '', kids = [pic, says ? el('small', { textContent: says }) : null], className = `cell ${of(c)}`;
      return redraw ? el('button', { type: 'button', className, ariaLabel: `Redraw ${c}${says ? `, ${says}` : ''}`, onclick: () => redraw(c) }, ...kids) : el('span', { className, title: says ? `${c}, drawn by ${says}` : c }, ...kids);
    })));
  }
  return box;
}

const VIEW = { x: -170, y: 860, size: 1080 }; // the square of the em shown on the drawing board
const recall = (k, v) => { try { if (v !== undefined) localStorage.setItem(k, v); return localStorage.getItem(k); } catch { return null; } };
let mem; export const sender = () => (mem ||= recall('signfont-sender') || recall('signfont-sender', crypto.randomUUID()) || crypto.randomUUID());

/** The drawing board for one letter. `send(shape, name)` does the sending; whatever it throws is shown. */
const LIKE = { A: 'HNV', B: 'EPRD', C: 'GOQ', D: 'OPRB', E: 'FLB', F: 'EPL', G: 'COQ', H: 'NETI', I: 'TLHE', J: 'UIT', K: 'RHE', L: 'EFTI', M: 'NHW', N: 'HMR', O: 'QCG', P: 'RBDF', Q: 'OCG', R: 'PBKE', S: 'CGO', T: 'IEFL', U: 'OJH', V: 'YWA', W: 'VMN', X: 'YVK', Y: 'VXT', Z: 'TE' };
/** A letter that was on the sign, to draw over: the one most like the letter wanted. */
const guide = (letters, char) => [...(LIKE[char] || '')].find((c) => (letters.sign || '').includes(c)) || '';
export function drawingBoard({ font, char, words, colours, version, send, painter = '' }) {
  const old = font.shape(char), pen = penOf(font, char, colours.sign), strokes = [], text = wordsWith(font, words, char), shift = Math.max(0, (VIEW.size + 2 * VIEW.x - old.adv) / 2);
  const cv = el('canvas', { className: 'drawing', ariaLabel: `Drawing board for ${char}. What to draw over lies underneath in grey.` }), thick = el('input', { type: 'range', min: 60, max: 150, value: 100 });
  const name = el('input', { type: 'text', maxLength: 40, autocomplete: 'name', value: recall('signfont-name') || painter }), err = el('p', { className: 'oops', role: 'alert' }), live = el('div', { className: 'live' }), under = el('div', { className: 'under', role: 'group', ariaLabel: 'What to draw over' });
  const button = (textContent, className, onclick) => el('button', { type: 'button', textContent, className, onclick }), go = button('Send it to the shop', 'main', async () => {
    if (!name.value.trim()) { err.textContent = 'Put your name first. The shop sees who drew it.'; name.focus(); return; }
    go.disabled = true; err.textContent = ''; recall('signfont-name', name.value.trim());
    try { await send({ adv: shape.adv, loops: shape.loops }, name.value.trim()); box.close(); } catch (e) { err.textContent = e.message; go.disabled = false; }
  });
  const undo = button('Undo', 'plain', () => { strokes.pop(); changed(); }), clear = button('Start again', 'plain', () => { strokes.length = 0; changed(); });
  const box = el('dialog', { className: 'redraw' }, el('div', { className: 'head' }, el('h2', { textContent: `Redraw ${char}` }), button('Close', 'plain', () => box.close())), el('p', { textContent: 'Draw in one go or several strokes. The line is steadied and gets the thickness of the sign’s own strokes.' + (pen.thin ? ' This sign has thick strokes and thin ones, so there are two brushes.' : '') }),
    el('div', { className: 'bench2' }, el('div', {}, under, cv, el('div', { className: 'acts tools' }, undo, clear, el('label', {}, 'Thickness', thick))), el('div', { className: 'side' }, live, el('label', { className: 'who' }, 'Your name', el('small', { textContent: 'Shown on the page beside your letter.' }), name), err, go)));
  box.addEventListener('close', () => box.remove()); name.oninput = () => { err.textContent = ''; };

  // what lies under the drawing: this letter as it is, or one of the sign's own letters to take the stroke from, or nothing
  let below = guide(colours, char) || char; const own = [...new Set((LIKE[char] || '') + (colours.sign || ''))].filter((c) => c !== char && (colours.sign || '').includes(c) && font.has(c)).slice(0, 4), pick = (c, t, label) => { const b = el('button', { type: 'button', textContent: t, ariaLabel: label, onclick: () => { below = c; mark(); paint(); } }); b.dataset.c = c; return b; };
  under.append(el('span', { textContent: 'Underneath' }), pick(char, `This ${char}`, `Show the ${char} as it is now underneath`), ...own.map((c) => pick(c, c, `Show the sign’s own ${c} underneath`)), pick('', 'Nothing', 'Show nothing underneath'));
  const mark = () => under.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.c === below)); mark();
  let thin = false; const brush = (t, on) => el('button', { type: 'button', textContent: t, onclick: () => { thin = on; hold(); } }), both = [brush('Thick', false), brush('Thin', true)], hold = () => both.forEach((b, i) => b.setAttribute('aria-pressed', !!i === thin)); hold();
  if (pen.thin) under.after(el('div', { className: 'under', role: 'group', ariaLabel: 'Brush' }, el('span', { textContent: 'Brush' }), ...both));
  let shape = null, now = null; const width = () => ({ v: (pen.v * thick.value) / 100, h: (pen.h * thick.value) / 100, flat: pen.flat, thin: pen.thin && (pen.thin * thick.value) / 100 });
  const paint = () => {
    const px = cv.clientWidth, dpr = Math.min(3, devicePixelRatio), c = cv.getContext('2d'); if (cv.width !== Math.round(px * dpr)) cv.width = cv.height = Math.round(px * dpr);
    const s = (px * dpr) / VIEW.size; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); c.setTransform(s, 0, 0, s, (shift - VIEW.x) * s, VIEW.y * s);
    c.strokeStyle = '#9db7d9'; c.lineWidth = 2.5; for (const y of [0, 700]) { c.beginPath(); c.moveTo(-900, -y); c.lineTo(1500, -y); c.stroke(); }
    if (below) { c.fillStyle = below === char ? '#dcdcdc' : '#bcd3ee'; c.fill(new Path2D(setLine(font, below).d)); } c.fillStyle = '#111'; ink(c, now ? [...strokes, now] : strokes, width());
  };
  const changed = () => {
    paint(); shape = strokes.length ? toShape(strokes, width(), old, font) : null; go.disabled = !shape; undo.disabled = clear.disabled = !strokes.length;
    const mine = shape ? { [char]: shape } : {}, line = (t, swap, other) => el('figure', {}, el('figcaption', { textContent: t }), panel(font, text, colours, swap, other));
    live.replaceChildren(line(`Now, version ${version}`, {}, mine), line(shape ? `With your ${char}` : `Your ${char} will show here`, mine, {}));
  };
  const at = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * VIEW.size + VIEW.x - shift, VIEW.y - ((e.clientY - r.top) / r.height) * VIEW.size]; };
  const straight = (line) => line.slice(1).map((q, i) => [line[i], line[i], q, q]); let line = [];
  cv.onpointerdown = (e) => { if (now || e.button) return; e.preventDefault(); cv.setPointerCapture(e.pointerId); line = [at(e)]; now = { id: e.pointerId, thin, dot: true, curves: [[line[0], line[0], line[0], line[0]]] }; paint(); };
  cv.onpointermove = (e) => { if (now?.id !== e.pointerId) return; for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) line.push(at(q)); now = { id: now.id, thin, curves: straight(line) }; paint(); };
  cv.onpointerup = cv.onpointercancel = (e) => { if (now?.id !== e.pointerId) return; now = null; const long = line.reduce((s, q, i) => s + (i ? Math.hypot(q[0] - line[i - 1][0], q[1] - line[i - 1][1]) : 0), 0); if (e.type === 'pointerup' && strokes.length < 20) strokes.push(long < 25 ? { thin, dot: true, curves: [[line[0], line[0], line[0], line[0].map((v) => v + 0.1)]] } : { thin, curves: steady(line) }); changed(); };
  thick.oninput = changed; document.body.append(box); box.showModal(); changed();
  const fit = new ResizeObserver(paint); fit.observe(cv); box.addEventListener('close', () => fit.disconnect());
  return box;
}

/** The shop's side: each letter waiting, before and after in the same words. */
export function waitingList({ font, fixes, words, colours, version, take, leave }) {
  return el('section', { className: 'waiting' }, el('h2', { textContent: fixes.length === 1 ? 'A letter came back' : `${fixes.length} letters came back` }), ...fixes.map((x) => {
    const err = el('p', { className: 'oops', role: 'alert' }), text = wordsWith(font, words, x.char), theirs = { [x.char]: x.glyph }, card = el('article', {});
    const act = (t, cls, f) => { const b = el('button', { type: 'button', className: cls, textContent: t, onclick: async () => { b.disabled = true; err.textContent = ''; try { await f(x); } catch (e) { err.textContent = e.message; b.disabled = false; } } }); return b; };
    card.append(el('p', { className: 'who' }, el('b', { textContent: x.name, dir: 'auto' }), ` redrew the ${x.char}${x.by || ''}`), el('div', { className: 'pair' },
      el('figure', {}, el('figcaption', { textContent: `Now, version ${version}` }), panel(font, text, colours, {}, theirs)), el('figure', {}, el('figcaption', { textContent: `With ${x.name}’s ${x.char}` }), panel(font, text, colours, theirs, {}))),
    el('div', { className: 'acts' }, act('Take it', 'main', take), act(`Keep my ${x.char}`, 'plain', leave)), err);
    return card;
  }));
}

/** Every version with who changed what. The owner can go back to any of them. */
export function versionList(history, current, use) {
  const err = el('p', { className: 'oops', role: 'alert' });
  return el('section', { className: 'versions' }, el('h2', { textContent: 'Versions of this font' }), el('ol', {}, ...history.map((v) => el('li', {}, el('b', { textContent: `Version ${v.n}` }), el('span', { textContent: v.char ? `${v.char} drawn by ${v.name}` : 'made from the photo of the sign' }),
    v.n === current ? el('em', { textContent: 'in use now' }) : use ? el('button', { type: 'button', className: 'plain', textContent: `Go back to version ${v.n}`, onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await use(v.n); } catch (x) { err.textContent = x.message; b.disabled = false; } } }) : null))), err);
}
export { openFont };
