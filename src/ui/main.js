import './signs.css';
import SIGNS from './signs.json';
import { lay, tidy, has, usable } from './paint.js';
import { alphabet, el } from './letters.js';
import { sealed } from './seal.js';

const $ = (s) => document.querySelector(s), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const url = (f) => new URL(`signs/${f}`, document.baseURI).href;
const words = $('#words'), wall = $('#wall');
// rows of four that split into rows of two; each row's shapes add up to about the same width
import ROWS from './wall.json';
const signs = Object.fromEntries(SIGNS.map((s) => [s.name, { ...s, family: `sign-${s.name}`, chars: new Set(s.how.sign + s.how.parts + s.how.pen) }]));
const TOP = signs.shulman, small = ROWS.flat().map((n) => signs[n]), list = [TOP, ...small];
const FIRST = 'Open 9 to 5'; if (still) words.value = FIRST;

const px = (e, o) => { for (const k in o) e.style[k] = o[k]; return e; };
/** One sign: the photograph, the patch that hides its words, and a canvas for the new ones. */
function hang(s, sizes) {
  const pc = (v, of) => `${(100 * v) / of}%`, srcset = `${url(s.name + '-s.webp')} 560w, ${url(s.name + '.webp')} ${s.w}w`;
  s.img = el('img', { alt: `Sign reading ${s.text}`, width: s.w, height: s.h, decoding: 'async', sizes, srcset, src: url(s.name + '.webp') });
  s.bare = px(el('img', { alt: '', src: url(s.name + '-bare.webp') }), { left: pc(s.bare[0], s.w), top: pc(s.bare[1], s.h), width: pc(s.bare[2], s.w), height: pc(s.bare[3], s.h) });
  s.cv = el('canvas', {}); s.over = el('span', { className: 'new' }, s.bare, s.cv);
  s.btn = px(el('button', { type: 'button', className: 'sign' }, s.img, s.over), { flexGrow: s.w / s.h, aspectRatio: `${s.w} / ${s.h}` });
  s.btn.addEventListener('click', () => open(s));
  s.paint = new Image(); s.paint.src = url(s.name + '-paint.webp');
  s.ready = Promise.all([document.fonts.load(`40px "${s.family}"`).then(() => usable(s.family)), s.paint.decode(), s.img.decode().catch(() => {}), s.bare.decode().catch(() => {})]);
  return s.btn;
}
const HALF = '(min-width: 800px) 50vw, 100vw'; $('#now').prepend(hang(TOP, HALF));
{ const a = $('#old img'); a.sizes = HALF; a.srcset = TOP.img.srcset; a.src = TOP.img.src; }
for (const row of ROWS) {
  const r = el('div', { className: 'four' });
  for (const pair of [row.slice(0, 2), row.slice(2)]) r.append(px(el('div', { className: 'two' }, ...pair.map((n) => hang(signs[n], '(min-width: 800px) 28vw, 50vw'))), { flexGrow: pair.reduce((a, n) => a + signs[n].w / signs[n].h, 0) }));
  wall.append(r);
}

{ // what is a photograph and what is not, and whose it is
  const real = small.filter((s) => s.credit), N = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
  $('#made').textContent = `The large sign at the top is a photograph; the words you type are not on the real sign. ${N[real.length]} of the twelve signs are photographs of real signs. The other ${N[12 - real.length].toLowerCase()} are drawings made for this page. The corners of every sign were set by hand. The photographs were cropped, and their words are painted over here, not on the real signs.`;
  $('#credits').append(...[TOP, ...real].map(({ text, credit: c }) => el('li', {}, `${text}: photo by ${c.author}, ${c.date}, ${c.licence}. `, el('a', { href: c.page, textContent: 'See the original photo' }))));
}

function place(s) { // the canvas lies on the board, whatever size the photo is shown at
  const w = s.btn.clientWidth; if (!w) return;
  lay(s.cv, s, tidy(words.value), w / s.w);
  s.btn.setAttribute('aria-label', `${s.text} sign, repainted. Open its alphabet`);
}
let due = 0;
const again = () => { cancelAnimationFrame(due); due = requestAnimationFrame(() => { list.filter((s) => s.live).forEach(place); tell(); }); };
function tell() {
  // name the gaps the way they were typed: whole runs, not single characters
  const text = tidy(words.value), kind = (c) => (c === ' ' || list.every((q) => has(q.chars, c)) ? 'all' : list.some((q) => has(q.chars, c)) ? 'few' : 'none'), runs = { few: new Set(), none: new Set(), all: new Set() }, say = [];
  let k0 = '', run = ''; for (const c of [...text, null]) { const k = c === null ? '' : kind(c); if (k !== k0 && run) { runs[k0].add(run); run = ''; } k0 = k; if (c) run += c; }
  const few = [...runs.few], none = [...runs.none];
  const names = (cs) => list.filter((q) => cs.some((r) => [...r].some((c) => has(q.chars, c)))).map((q) => q.text.replace('コーヒー ', '').toUpperCase()).join(', ');
  if (few.length) say.push(`Only ${names(few)} has ${few.join(', ')}.`);
  if (none.length) say.push(`No sign has ${none.join(', ')}.`);
  $('#missing').textContent = say.length ? `${say.join(' ')} The gaps show as boxes. Signfont builds A–Z, 0–9, accents such as é and ñ, and £ € ¥ & ? ! . , - ' : / + ( ) % @ $ ‘ ’ “ ”.` : '';
}
// a long line shrinks to stay in view
const fit = () => { words.style.fontSize = ''; const w = words.scrollWidth, v = words.clientWidth; if (w > v) words.style.fontSize = `${Math.max(18, Math.floor((parseFloat(getComputedStyle(words).fontSize) * v) / w))}px`; };
words.addEventListener('input', () => { fit(); again(); }); addEventListener('resize', fit); new ResizeObserver(again).observe(wall); new ResizeObserver(again).observe($('#now'));
$('#before').addEventListener('click', (e) => { const on = !wall.classList.contains('before'); wall.classList.toggle('before', on); e.target.setAttribute('aria-pressed', on); });

// once, on arrival: the old words stand for a moment, then each sign is repainted from left to right
Promise.all(list.map((s) => s.ready)).then(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  if (!still) { await wait(450); for (const c of FIRST) { if (words.value !== FIRST.slice(0, FIRST.indexOf(c, words.value.length))) break; words.value += c; await wait(45); } await wait(120); }
  list.forEach((s, i) => { s.live = true; place(s); if (still) s.over.classList.add('on'); else s.over.animate([{ clipPath: 'inset(0 100% 0 0)', visibility: 'visible' }, { clipPath: 'inset(0 0 0 0)', visibility: 'visible' }], { duration: i ? 420 : 700, delay: i ? 700 + i * 120 : 0, easing: 'cubic-bezier(.3,0,.3,1)', fill: 'backwards' }).finished.then(() => { s.over.classList.add('on'); place(s); }); });
  fit(); tell(); document.documentElement.dataset.ready = '1';
});

const sheets = import.meta.glob('./signs/*.json'), sheet = $('#sheet');
async function open(s) {
  let g; try { g = (await sheets[`./signs/${s.name}.json`]()).default; } catch (e) { if (sealed()) return location.reload(); throw e; } // after a photo this page loads nothing: start it afresh
  sheet.replaceChildren(el('button', { type: 'button', className: 'close', textContent: 'Close', onclick: () => sheet.close() }), el('h2', { id: 'sheet-title', textContent: `The font from ${s.text}` }),
    el('img', { className: 'source', src: url(s.name + '.webp'), alt: `The original sign, reading ${s.text}`, width: s.w, height: s.h }), alphabet(g, s.how),
    el('p', { className: 'files' }, el('a', { className: 'main', href: url(s.name + '.ttf'), download: `signfont-${s.name}.ttf`, textContent: 'Download .ttf' }), el('a', { href: url(s.name + '.woff2'), download: `signfont-${s.name}.woff2`, textContent: 'Download .woff2' })));
  sheet.showModal();
}
sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });

if (location.hash.startsWith('#/s/')) location.replace(`shelf.html${location.hash}`); // short links to the shelf work from the front page too
let own, late;
// another width asks for another file, which a page that held a photo may not load: then it starts afresh
const lost = () => sealed() && list.some((s) => !s.img.naturalWidth || !s.bare.naturalWidth);
addEventListener('resize', () => { clearTimeout(late); late = setTimeout(() => { if (!$('#wall-view').hidden && lost()) location.reload(); }, 400); });
async function route() {
  const on = location.hash === '#photo'; $('#wall-view').hidden = on; $('#photo-view').hidden = !on; scrollTo(0, 0);
  if (on) { own ||= (await import('./photo.js')).start($('#photo-view')); own.focus(); } else if (lost()) location.reload(); else again();
}
addEventListener('hashchange', route); if (location.hash === '#photo') route();
