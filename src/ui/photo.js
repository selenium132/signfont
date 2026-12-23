// Your own photo: corners, letters, font. Setting the corners by hand is the main road, because on real photos
// it doubles what gets read (docs/REAL_PHOTOS.md).
import Engine from './worker.js?worker&inline'; // inline, so that the page's connect-src 'none' binds it too
import { flatten } from '../engine/quad.js';
import { lay, tidy, spoken, has, picture, usable } from './paint.js';
import { alphabet, el } from './letters.js';
import { put, cut } from './handoff.js';
import { seal } from './seal.js';
const NS = 'http://www.w3.org/2000/svg', url = (f) => new URL(`signs/${f}`, document.baseURI).href;
const line = (cls) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('class', cls); return p; };
const SAMPLES = [['rooms', 'ROOMS'], ['fishing', 'FISHING OFF BOAT RAMP PROHIBITED'], ['market', 'GROCERIES MEATS VEGETABLES', [[.022, .277], [.833, .242], [.833, .37], [.022, .405]]]], NAMES = ['Top left', 'Top right', 'Bottom right', 'Bottom left'];

/** A box for words that wraps and grows, so that no part of a long text is out of sight. Enter is left to the caller. */
function words(value, maxLength, more = {}) {
  const t = el('textarea', { className: 'says', rows: 1, value, maxLength, autocomplete: 'off', spellcheck: false, ...more });
  const fit = () => { t.classList.toggle('long', t.value.length > 18); t.style.height = 'auto'; if (t.scrollHeight) t.style.height = `${t.scrollHeight + 3}px`; };
  t.addEventListener('keydown', (e) => e.key === 'Enter' && e.preventDefault()); t.addEventListener('input', fit); new ResizeObserver(fit).observe(t);
  return t;
}

export function start(root) {
  const w = new Engine(), waiting = new Map(); let ids = 0;
  w.onmessage = ({ data }) => { const { ok, no } = waiting.get(data.id); waiting.delete(data.id); data.error ? no(new Error(data.error)) : ok(data); };
  const ask = (job, m = {}, move = []) => new Promise((ok, no) => { const id = ++ids; waiting.set(id, { ok, no }); w.postMessage({ id, job, ...m }, move); });
  root._ask = ask;
  let S = { step: 'photo' }, turn = 0; // turn: answers to a photo you have since replaced are dropped

  const title = el('h1', { textContent: 'Make a font from your sign', tabIndex: -1 }), steps = el('ol', { className: 'steps' }), body = el('div');
  root.className = 'own'; root.append(el('div', { className: 'bar' }, title, el('a', { href: '#', textContent: 'Back to the signs' })), steps, body);
  const STEPS = [['photo', 'Photo'], ['corners', 'Corners'], ['letters', 'Letters'], ['font', 'Font']], can = { photo: () => true, corners: () => S.photo, letters: () => S.read, font: () => S.font };
  const go = (step) => { S.step = step; steps.replaceChildren(...STEPS.map(([k, t]) => { const b = el('button', { type: 'button', textContent: t, disabled: !can[k](), onclick: () => go(k) }); if (k === step) b.setAttribute('aria-current', 'step'); return el('li', {}, b); })); body.replaceChildren(views[step]()); };

  // ---- 1. the photo
  const pics = SAMPLES.map(([n, t]) => el('img', { src: url(`${n}.webp`), alt: `Try the ${t} sign` })); // loaded once: after a photo is chosen nothing more may be
  async function take(blob, text = '', ring) { // ring: a sample whose line is already ringed, corners as shares of the photo
    seal();
    let bmp; try { bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch { return oops('This browser cannot open that file. Save it as a JPEG and try again.'); }
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), cv = el('canvas', { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) }), c = cv.getContext('2d', { willReadFrequently: true });
    c.drawImage(bmp, 0, 0, cv.width, cv.height); const d = c.getImageData(0, 0, cv.width, cv.height), W = cv.width, H = cv.height, my = ++turn;
    S = { step: 'corners', named: '', photo: cv, img: { width: W, height: H, data: d.data }, text, touched: !!ring, quad: (ring || [[0.2, 0.3], [0.8, 0.3], [0.8, 0.7], [0.2, 0.7]]).map(([x, y]) => [x * W, y * H]) };
    go('corners');
    await guess(my);
  }
  async function guess(my) {
    const { width: W, height: H, data } = S.img, g = await ask('photo', { img: { width: W, height: H, data: data.slice() } });
    if (my === turn && !S.touched && g.quad) { S.quad = g.quad.map(([x, y]) => [Math.min(W, Math.max(0, x)), Math.min(H, Math.max(0, y))]); S.move?.(); }
  }
  /** Turn the photo a quarter to the right. Rings that were set by hand stay on the corners they were put on. */
  async function quarter() {
    const { photo } = S, W = photo.width, H = photo.height, cv = el('canvas', { width: H, height: W }), c = cv.getContext('2d', { willReadFrequently: true }), my = ++turn;
    c.translate(H, 0); c.rotate(Math.PI / 2); c.drawImage(photo, 0, 0); c.setTransform(1, 0, 0, 1, 0, 0); const d = c.getImageData(0, 0, H, W), at = S.quad.map(([x, y]) => [H - y, x]);
    S = { ...S, photo: cv, img: { width: H, height: W, data: d.data }, quad: S.touched ? [at[3], at[0], at[1], at[2]] : [[0.2 * H, 0.3 * W], [0.8 * H, 0.3 * W], [0.8 * H, 0.7 * W], [0.2 * H, 0.7 * W]], read: null, font: null, working: false };
    go('corners'); body.querySelector('.turn').focus({ preventScroll: true });
    if (S.touched) await ask('turned', { img: { width: H, height: W, data: d.data.slice() } }); else await guess(my);
  }
  let oops = () => {};
  const views = {
    photo() {
      const file = el('input', { type: 'file', accept: 'image/*', id: 'file', onchange: () => file.files[0] && take(file.files[0]) }), err = el('p', { className: 'oops', role: 'alert' }); oops = (t) => { err.textContent = t; };
      const drop = el('div', { className: 'drop' }, file, el('label', { className: 'main', htmlFor: 'file', textContent: 'Choose a photo' }), el('p', {}, el('span', { className: 'mouse', textContent: 'Or drop one here. ' }), 'Large plain letters in one colour, taken from the front, work best. Letters in several colours, bent letters and letters with pictures inside mostly fail.'), el('p', { textContent: 'Your photo stays on this device. This page does not send it.' }), err);
      drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); }); drop.addEventListener('dragleave', () => drop.classList.remove('over'));
      drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) take(f); });
      const tries = el('div', { className: 'tries' }, ...SAMPLES.map(([, t, ring], i) => { const im = pics[i]; return el('button', { type: 'button', onclick: async () => { await im.decode(); const c = el('canvas', { width: im.naturalWidth, height: im.naturalHeight }); c.getContext('2d').drawImage(im, 0, 0); c.toBlob((b) => take(b, t, ring), 'image/png'); } }, im); }));
      return el('div', {}, drop, el('p', { textContent: 'No photo at hand? Try one of these.' }), tries, el('p', { className: 'note', textContent: 'The last one is Shulman’s Market, Washington, D.C. Photo by Louise Rosskam, 1941 or 1942, Library of Congress, no known restrictions.' }));
    },

    // ---- 2. the corners
    corners() {
      const { photo } = S, W = photo.width, H = photo.height, svg = document.createElementNS(NS, 'svg'), a = line('edge under'), b = line('edge'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); a.setAttribute('vector-effect', 'non-scaling-stroke'); b.setAttribute('vector-effect', 'non-scaling-stroke'); svg.append(a, b);
      const stage = el('div', { className: 'stage' }, photo, svg), loupe = el('canvas', { className: 'loupe', width: 232, height: 232, hidden: true }), flat = el('canvas', { className: 'flat' }), warn = el('p', { className: 'oops', role: 'status' });
      stage.style.maxWidth = `calc((100dvh - 150px) * ${(W / H).toFixed(4)})`;
      const says = words(S.text, 200, { enterKeyHint: 'go' }), next = el('button', { type: 'button', className: 'main', textContent: 'Find the letters' }), busy = el('p', { className: 'busy', role: 'status' });
      const small = shrinkTo(photo, 900), knobs = S.quad.map((_, i) => { const k = el('button', { type: 'button', className: 'corner', 'aria-label': `${NAMES[i]} corner. Arrow keys move it.` }); stage.append(k); return k; }); stage.append(loupe);
      const crossed = () => { let s = 0; for (let i = 0; i < 4; i++) { const [p, q, r] = [S.quad[i], S.quad[(i + 1) % 4], S.quad[(i + 2) % 4]]; s += Math.sign((q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0])); } return s !== 4; };
      const need = 'Type the words first. Capitals or small letters, either will do.', turnIt = el('button', { type: 'button', className: 'plain turn', textContent: 'Turn the photo', onclick: quarter }); let raf = 0;
      const preview = () => { raf = 0; if (crossed()) return; const k = small.width / W, f = flatten(small, S.quad.map(([x, y]) => [x * k, y * k]), 520); flat.width = f.width; flat.height = f.height; flat.getContext('2d').putImageData(new ImageData(f.data, f.width, f.height), 0, 0); };
      const move = S.move = () => {
        const d = `M${S.quad.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L')}Z`, bad = crossed(); a.setAttribute('d', d); b.setAttribute('d', d);
        const mx = S.quad.reduce((s, q) => s + q[0], 0) / 4, my = S.quad.reduce((s, q) => s + q[1], 0) / 4, u = (stage.clientWidth || 360) / W;
        const low = S.quad.some((q, i) => { const r = S.quad[(i + 1) % 4]; return Math.hypot(q[0] - r[0], q[1] - r[1]) * u < 52; });
        S.quad.forEach(([x, y], i) => { // on a low, wide sign the rings crowd each other, so there each is held from its outer side
          const near = (m) => Math.sign(m) * Math.min(20, Math.max(0, 30 - Math.abs(m) * u)), s = knobs[i].style, side = (k) => [(S.quad[k][0] - x) * u, (S.quad[k][1] - y) * u]; knobs[i].classList.toggle('low', low);
          // no room for four rings over the letters: small ones stand outside, each with a dot on its corner
          if (low) {
            const [p, q] = [side((i + 3) % 4), side((i + 1) % 4)].map(([a, b]) => { const l = Math.hypot(a, b) || 1; return [a / l, b / l]; }), l = Math.hypot(p[0] + q[0], p[1] + q[1]) || 1, out = (k, v, n) => Math.min(n * u - v * u + 6, Math.max(-v * u - 6, (-30 * (p[k] + q[k])) / l));
            s.left = `${(100 * x) / W}%`; s.top = `${(100 * y) / H}%`; s.setProperty('--ox', `${out(0, x, W)}px`); s.setProperty('--oy', `${out(1, y, H)}px`); return;
          }
          s.left = `${(100 * x) / W}%`; s.top = `${(100 * y) / H}%`; s.setProperty('--ox', `${near(x - mx)}px`); s.setProperty('--oy', `${near(y - my)}px`);
        });
        svg.classList.toggle('crossed', bad); warn.textContent = bad ? 'Two edges cross. Each ring belongs on its own corner.' : ''; next.disabled = bad || !spoken(says.value) || S.working; if (!S.working && (busy.textContent === need || !busy.textContent)) busy.textContent = spoken(says.value) ? '' : need; if (!raf) raf = requestAnimationFrame(preview);
      };
      const zoom = (i) => { // the photo round the corner, enlarged, held away from the finger
        const [x, y] = S.quad[i], c = loupe.getContext('2d'), z = Math.max(2.2, (3.2 * stage.clientWidth) / W) * 2, n = 232, X = (x / W) * stage.clientWidth, Y = (y / H) * stage.clientHeight;
        c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#444'; c.fillRect(0, 0, n, n); c.setTransform(z, 0, 0, z, n / 2 - x * z, n / 2 - y * z); c.drawImage(photo, 0, 0);
        c.beginPath(); S.quad.forEach((p, k) => (k ? c.lineTo(...p) : c.moveTo(...p))); c.closePath(); c.lineWidth = 7 / z; c.strokeStyle = '#111'; c.stroke(); c.lineWidth = 3 / z; c.strokeStyle = '#fff'; c.stroke();
        c.setTransform(1, 0, 0, 1, 0, 0); for (const [w, q] of [[6, '#fff'], [2, '#0b4da2']]) { c.lineWidth = w; c.strokeStyle = q; c.beginPath(); c.moveTo(n / 2 - 26, n / 2); c.lineTo(n / 2 + 26, n / 2); c.moveTo(n / 2, n / 2 - 26); c.lineTo(n / 2, n / 2 + 26); c.stroke(); }
        const up = stage.getBoundingClientRect().top + Y > 156; const slim = stage.clientWidth < 520; // on a phone the glass goes to the other side, clear of the finger and the ring
        loupe.style.left = `${slim ? (X > stage.clientWidth / 2 ? 0 : stage.clientWidth - 116) : Math.min(stage.clientWidth - 116, Math.max(0, X - 58))}px`; loupe.style.top = `${slim ? Math.min(stage.clientHeight - 116, Math.max(0, Y - 58)) : up ? Y - 156 : Y + 44}px`; loupe.hidden = false;
      };
      const set = (i, x, y) => { S.touched = true; S.quad[i] = [Math.min(W, Math.max(0, x)), Math.min(H, Math.max(0, y))]; move(); zoom(i); };
      knobs.forEach((k, i) => {
        let from = null;
        k.addEventListener('pointerdown', (e) => { S.touched = true; k.setPointerCapture(e.pointerId); from = [e.clientX, e.clientY, ...S.quad[i]]; zoom(i); });
        k.addEventListener('pointermove', (e) => { if (!from) return; const r = W / stage.clientWidth; set(i, from[2] + (e.clientX - from[0]) * r, from[3] + (e.clientY - from[1]) * r); });
        const end = () => { from = null; loupe.hidden = true; }; k.addEventListener('pointerup', end); k.addEventListener('pointercancel', end); k.addEventListener('blur', end);
        k.addEventListener('keydown', (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return; e.preventDefault(); const n = e.shiftKey ? 10 : 1; set(i, S.quad[i][0] + d[0] * n, S.quad[i][1] + d[1] * n); });
      });
      says.addEventListener('input', () => { S.text = says.value; move(); });
      const run = async () => {
        if (next.disabled) return; const my = turn; S.working = true; next.disabled = true; busy.replaceChildren('Reading the sign. This takes a few seconds.', el('i', { className: 'going' }));
        try { const r = await ask('read', { quad: S.quad.map((p) => [...p]), text: spoken(says.value) }); if (my !== turn) return; S.working = false; S.font = null; S.read = r; S.pick = Math.max(0, r.letters.findIndex((l) => l.odd || !l.box)); if (r.none || !r.letters.some((l) => l.box)) { S.read = null; busy.textContent = 'No letters found. Drag the rings close around the words, and check the spelling above.'; } else return go('letters'); }
        catch { S.working = false; busy.textContent = 'Something went wrong while reading. Move the corners a little and try again.'; }
        move();
      };
      next.addEventListener('click', run); says.addEventListener('keydown', (e) => e.key === 'Enter' && run()); move();
      return el('div', { className: 'bench' }, stage, el('div', { className: 'panel' }, el('p', { textContent: 'Drag the four rings close around the words you want. One sign only, and leave other signs and walls outside.' }), flat, turnIt, warn, el('label', {}, 'What do the words inside the rings say?', says), next, busy));
    },

    // ---- 3. the letters
    letters() {
      const { flat } = S.read, cv = el('canvas', { width: flat.width, height: flat.height }), svg = document.createElementNS(NS, 'svg'); cv.getContext('2d').putImageData(new ImageData(flat.data, flat.width, flat.height), 0, 0); svg.setAttribute('viewBox', `0 0 ${flat.width} ${flat.height}`);
      const stage = el('div', { className: 'stage draw' }, cv, svg), found = el('div', { className: 'found' }), tell = el('p', { role: 'status' }), got = el('div', { className: 'got' }), make = el('button', { type: 'button', className: 'main', textContent: 'Make the font' }), ask1 = el('div', { className: 'ask' }), bad = el('div', { className: 'bad', role: 'alert' }), busy = el('p', { className: 'busy', role: 'status' }); let drag = null, note = '';
      stage.style.maxWidth = `calc((100dvh - 150px) * ${(flat.width / flat.height).toFixed(4)})`;
      const d = ([x0, y0, x1, y1]) => `M${x0} ${y0}H${x1}V${y1}H${x0}Z`;
      const show = () => {
        const L = S.read.letters, nth = (l) => { const same = L.filter((q) => q.ch === l.ch); return same.length > 1 ? `${l.ch} ${same.indexOf(l) + 1}` : l.ch; }, p = L[S.pick], miss = L.filter((l) => !l.box && !l.out), odd = L.filter((l) => l.odd);
        svg.replaceChildren(...L.flatMap((l, i) => { const b = i === S.pick && drag ? drag : l.box; if (!b) return []; return ['box under', 'box'].map((c) => { const q = line(c + (i === S.pick ? ' pick' : '')); q.setAttribute('d', d(b)); return q; }); }).sort((a, b) => a.classList.contains('pick') - b.classList.contains('pick')));
        const u = flat.width / (cv.clientWidth || 800); const above = L.every((l) => !l.box || l.box[1] > 23 * u); L.forEach((l, i) => { const b = i === S.pick && drag ? drag : l.box; if (!b) return; const t = document.createElementNS(NS, 'text'); t.setAttribute('class', 'tag'); t.setAttribute('x', (b[0] + b[2]) / 2); t.setAttribute('y', above ? b[1] - 7 * u : b[3] + 20 * u); t.style.fontSize = `${17 * u}px`; t.style.strokeWidth = `${5 * u}px`; t.textContent = l.ch; svg.append(t); });
        const g = drag || p.box; if (g) for (const [x, y] of [[g[0], g[1]], [g[2], g[1]], [g[2], g[3]], [g[0], g[3]]]) { const r = document.createElementNS(NS, 'rect'), z = 5 * u; for (const [k, v] of Object.entries({ x: x - z, y: y - z, width: 2 * z, height: 2 * z, class: 'grip' })) r.setAttribute(k, v); svg.append(r); }
        stage.style.marginBottom = above ? '' : `${Math.max(0, Math.max(...L.map((l) => (l.box ? l.box[3] : 0))) / u + 28 - flat.height / u)}px`; // letters named under a low sign keep clear of the text below
        found.replaceChildren(...L.map((l, i) => { const b = el('button', { type: 'button', onclick: () => { S.pick = i; note = ''; show(); } }); b.setAttribute('aria-pressed', i === S.pick); b.setAttribute('aria-label', l.odd ? `${nth(l)}, please check` : l.box ? `${nth(l)}, found` : l.out ? `${nth(l)}, left out` : `${nth(l)}, not found`); if (l.odd) b.className = 'odd';
          if (l.box) { const [x0, y0, x1, y1] = l.box, k = Math.min(48 / (y1 - y0), 72 / (x1 - x0)), c = el('canvas', { width: Math.max(1, 2 * k * (x1 - x0)), height: Math.max(1, 2 * k * (y1 - y0)) }); c.style.width = `${c.width / 2}px`; c.getContext('2d').drawImage(cv, x0, y0, x1 - x0, y1 - y0, 0, 0, c.width, c.height); b.append(c); } else b.className = l.out ? 'gone out' : 'gone'; b.append(el('b', { textContent: (l.box && !l.odd) || l.out ? nth(l) : `${nth(l)} ?` })); return b; }));
        const off = L.length > 2 && odd.filter((l) => !l.cut).length + miss.length >= 0.3 * L.length; // the rings or the words are wrong, not the paint
        tell.textContent = note || (p.cut && !off ? `Something runs across this ${p.ch} and cuts it up. The black letter is what the font will get. Use it as it is, draw a box around a better ${p.ch}, or leave it out.` : p.odd ? `The black letter is what the font will get. Is it a whole ${p.ch}, with nothing missing and nothing else stuck to it? If not, draw a closer box on the sign.` : p.box ? (miss.length ? `${miss.map((l) => l.ch).join(' ')} not found. Pick it, then draw a box around it on the sign.` : 'Is each box around the right letter? To fix one, pick it, then drag its edges or draw a new box.') : p.out ? `The font will do without the sign’s own ${p.ch}, and draw one to match. To use it after all, draw a box around it on the sign.` : `${p.ch} was not found. Draw a box around it on the sign, or leave it out.`);
        ask1.replaceChildren(...(p.odd && !drag ? [el('button', { type: 'button', className: 'plain', textContent: `Yes, it is ${p.ch} and nothing else`, onclick: () => settle(true) }), el('button', { type: 'button', className: 'plain', textContent: 'Leave it out', onclick: () => settle(false) })] : !p.box && !p.out && !drag ? [el('button', { type: 'button', className: 'plain', textContent: `Leave ${p.ch} out`, onclick: () => settle(false) })] : []));
        // the letter on the sign next to the letter in the font, before anyone has to answer
        got.replaceChildren(); got.hidden = !(p.shape && !drag); if (!got.hidden) { const [x0, y0, x1, y1] = p.box, c = el('canvas', { width: Math.max(1, Math.round((144 * (x1 - x0)) / (y1 - y0))), height: 144 }), g = document.createElementNS(NS, 'svg'), q = document.createElementNS(NS, 'path'), [a, b, w, h] = p.shape.box; c.getContext('2d').drawImage(cv, x0, y0, x1 - x0, y1 - y0, 0, 0, c.width, 144); g.setAttribute('viewBox', `${a - 12} ${b - 12} ${w + 24} ${h + 24}`); g.setAttribute('role', 'img'); g.setAttribute('aria-label', `The ${p.ch} the font will get`); q.setAttribute('d', p.shape.d); q.setAttribute('fill-rule', 'evenodd'); g.append(q); got.append(el('figure', {}, c, el('figcaption', { textContent: 'On the sign' })), el('figure', {}, g, el('figcaption', { textContent: 'In the font' }))); }
        bad.hidden = !off;
        if (off && !bad.firstChild) bad.append(el('p', { textContent: `${odd.length + miss.length} of ${L.length} letters do not match “${S.text.trim()}”. The rings may hold something else too, or the words may differ.` }), el('button', { type: 'button', className: 'plain', textContent: 'Move the rings or change the words', onclick: () => go('corners') }));
        const open = odd.length + miss.length; make.disabled = !L.some((l) => l.box) || open > 0 || S.working; if (!S.working) busy.textContent = open ? `Check the ${open === 1 ? 'letter' : `${open} letters`} marked ? first.` : '';
      };
      const onward = () => { const L = S.read.letters, i = L.findIndex((q) => q.odd), k = i >= 0 ? i : L.findIndex((q) => !q.box && !q.out); if (k >= 0) S.pick = k; };
      const settle = async (keep) => { const r = await ask('settle', { at: S.read.letters[S.pick].at, keep }); S.read.letters = r.letters; S.font = null; note = ''; onward(); show(); };
      const at = (e) => { const r = cv.getBoundingClientRect(); return [Math.min(flat.width, Math.max(0, ((e.clientX - r.left) * flat.width) / r.width)), Math.min(flat.height, Math.max(0, ((e.clientY - r.top) * flat.height) / r.height))]; }; let p0 = null;
      let hold = null;
      const near = (p, b) => { if (!b) return null; const r = (14 * flat.width) / cv.clientWidth, in1 = (v, a, c) => v > a - r && v < c + r, h = [Math.abs(p[0] - b[0]) < r, Math.abs(p[1] - b[1]) < r, Math.abs(p[0] - b[2]) < r, Math.abs(p[1] - b[3]) < r]; return in1(p[0], b[0], b[2]) && in1(p[1], b[1], b[3]) && h.some(Boolean) ? h : null; };
      stage.addEventListener('pointerdown', (e) => { stage.setPointerCapture(e.pointerId); p0 = at(e); hold = near(p0, S.read.letters[S.pick].box); });
      stage.addEventListener('pointermove', (e) => { if (!p0) return; const p = at(e); if (hold) { const b = S.read.letters[S.pick].box; if ((hold[0] || hold[2]) && Math.abs((hold[0] ? b[2] : b[0]) - p[0]) < 0.4 * (b[2] - b[0]) && (hold[1] || hold[3]) && Math.abs((hold[1] ? b[3] : b[1]) - p[1]) < 0.4 * (b[3] - b[1])) hold = null; /* crossing the whole box means a new one is being drawn */ }
        if (hold) { const b = S.read.letters[S.pick].box, q = b.map((v, i) => (hold[i] && Math.hypot(p[0] - p0[0], p[1] - p0[1]) > 3 ? p[i % 2] : v)); drag = q.some((v, i) => v !== b[i]) ? [Math.min(q[0], q[2]), Math.min(q[1], q[3]), Math.max(q[0], q[2]), Math.max(q[1], q[3])] : null; return show(); } drag = [Math.min(p0[0], p[0]), Math.min(p0[1], p[1]), Math.max(p0[0], p[0]), Math.max(p0[1], p[1])]; if (drag[2] - drag[0] < 6 && drag[3] - drag[1] < 6) drag = null; show(); });
      stage.addEventListener('pointercancel', () => { p0 = drag = null; show(); });
      stage.addEventListener('pointerup', async () => {
        const box = drag, p = p0; p0 = null; if (!p) return;
        if (!box) { const i = S.read.letters.findIndex((l) => l.box && p[0] >= l.box[0] && p[0] <= l.box[2] && p[1] >= l.box[1] && p[1] <= l.box[3]); if (i >= 0) { S.pick = i; note = ''; show(); } return; }
        const l = S.read.letters[S.pick], r = await ask('rebox', { at: l.at, ch: l.ch, box }); drag = null; S.read.letters = r.letters; S.font = null; note = r.empty ? `There is no paint in that box. Draw it around the whole ${l.ch}.` : ''; if (!r.empty) onward(); show();
      });
      make.addEventListener('click', async () => {
        const my = turn; S.working = true; make.disabled = true; busy.replaceChildren('Building the missing letters. This takes a few seconds.', el('i', { className: 'going' }));
        try { const r = await ask('build'); if (my !== turn) return; S.working = false; if (r.none) throw 0; await ready(r); if (my === turn) go('font'); } catch { S.working = false; busy.textContent = 'These boxes did not make a font. Redraw them around whole letters and try again.'; show(); }
      });
      show(); new ResizeObserver(show).observe(stage);
      return el('div', { className: 'bench' }, stage, el('div', { className: 'panel' }, S.read.turns ? el('p', { className: 'note', textContent: S.read.turns === 2 ? 'The words were upside down, so they are turned here.' : 'The words were on their side, so they are turned here.' }) : null, S.read.hard?.two || S.read.hard?.band ? el('p', { className: 'note', textContent: S.read.hard.two ? 'These letters are painted in more than one colour. The font takes their shape. New words get one colour, and the board behind them may look patchy.' : 'These letters have an outline or a shadow. The font takes the letter inside it. Traces may stay on the board.' }) : null, bad, tell, got, ask1, found, make, busy));
    },

    // ---- 4. the font
    font() {
      const f = S.font, W = S.photo.width, H = S.photo.height, over = el('span', { className: 'new on' }), cv = el('canvas'), pc = (v, n) => `${(100 * v) / n}%`; f.patch.style.cssText = ''; Object.assign(f.patch.style, { position: 'absolute', left: pc(f.bare.x, W), top: pc(f.bare.y, H), width: pc(f.bare.width, W), height: pc(f.bare.height, H) }); over.append(f.patch, cv);
      const stage = el('div', { className: 'stage' }, S.photo, over), says = words(S.words ?? 'Open 9 to 5', 60), name = el('input', { className: 'says name', type: 'text', value: S.named ||= title2(S.text), maxLength: 40, autocomplete: 'off', spellcheck: false }), slug = () => S.named.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'my-sign', miss = el('p', { role: 'status' }); name.addEventListener('input', () => { S.named = name.value.trim() || 'My sign'; }); stage.style.maxWidth = `calc((100dvh - 150px) * ${(W / H).toFixed(4)})`;
      const draw = () => { const k = stage.clientWidth / W; if (!k) return; const t = tidy(says.value); S.words = says.value; lay(cv, f, t, k); const none = [...new Set(t)].filter((c) => !has(f.chars, c)); miss.textContent = none.length ? `This font has no ${none.join(' ')}. An empty box marks the gap.` : ''; };
      const orig = el('button', { type: 'button', className: 'plain', textContent: 'Show the original', onclick: () => { over.hidden = !over.hidden; orig.setAttribute('aria-pressed', over.hidden); } }); orig.style.justifySelf = 'start';
      says.addEventListener('input', () => { over.hidden = false; orig.setAttribute('aria-pressed', false); draw(); }); new ResizeObserver(draw).observe(stage);
      const saved = el('p', { role: 'status' }), save = (kind, cls) => el('button', { type: 'button', className: cls, textContent: `Download .${kind}`, onclick: async () => { // made here, under the name in the box
        try { const r = await ask('file', { kind, name: S.named }), u = URL.createObjectURL(new Blob([r.file], { type: `font/${kind}` })), a = el('a', { href: u, download: `${slug()}.${kind}` }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); saved.textContent = `Saved as “${S.named}”.`; }
        catch (e) { console.warn(e); saved.textContent = `.${kind} could not be made in this browser.`; } } });
      const files = el('p', { className: 'files' }, save('ttf', 'main'), save('woff2', 'plain'));
      const png = el('button', { type: 'button', className: 'plain', textContent: 'Save the picture as PNG', onclick: () => { // made here, on this device
        picture(S.photo, f.patch, f.bare, f, tidy(says.value)).toBlob((b) => { const u = URL.createObjectURL(b), a = el('a', { href: u, download: `${slug()}.png` }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }, 'image/png'); } }); png.style.justifySelf = 'start';
      const up = el('button', { type: 'button', className: 'plain', textContent: 'Give this lettering its own page', onclick: async () => { // the font and the sign alone, left in this browser for shelf.html
        const words = tidy(says.value) || 'Open late'; up.disabled = true; try { await put({ ttf: (await ask('file', { kind: 'ttf', name: S.named })).file, how: f.how, words, picture: await cut(picture(S.photo, f.patch, f.bare, f, words), f.quad, flatten) }); location.href = 'shelf.html#/new'; } catch (e) { console.warn(e); up.disabled = false; up.textContent = 'This browser would not keep the font. Try again'; } } }); up.style.justifySelf = 'start';
      return el('div', {}, el('div', { className: 'bench' }, stage, el('div', { className: 'panel' }, el('label', {}, 'Type your hours or a price. The sign repaints.', says), miss, orig, png, el('label', {}, 'Name of the font', name), files, saved, up, el('p', { className: 'note', textContent: 'Its page has a link you can send to a sign painter. You choose there whether a picture of the sign goes with it.' }), el('p', { className: 'note', textContent: 'A sign can be someone’s work or mark. Check before you sell with it.' }))), el('div', { className: 'result' }, alphabet(f.glyphs, f.how)));
    },
  };

  let faces = 0;
  async function ready(r) {
    const family = `own-${++faces}`, ttfUrl = URL.createObjectURL(new Blob([r.ttf], { type: 'font/ttf' })), face = new FontFace(family, `url(${ttfUrl})`); document.fonts.add(await face.load()); await usable(family);
    const canvas = (d, w, h) => { const c = el('canvas', { width: w, height: h }); c.getContext('2d').putImageData(new ImageData(d, w, h), 0, 0); return c; };
    S.font = { ...r, family, ttfUrl, quad: S.read.quad.map((p) => [...p]), chars: new Set(r.how.sign + r.how.parts + r.how.pen), patch: canvas(r.bare.data, r.bare.width, r.bare.height), paint: canvas(r.paint, ...r.board) };
  }
  go('photo');
  return { focus: () => title.focus({ preventScroll: true }) };
}
/** A font needs a name of its own, or two of them collide once installed: the first words of the sign. */
const title2 = (s) => tidy(s).replace(/[^A-Za-z0-9 ]/g, '').trim().toLowerCase().split(/ +/).slice(0, 3).join(' ').replace(/(^| )\S/g, (c) => c.toUpperCase()).slice(0, 28) || 'My sign';
function shrinkTo(cv, max) { const k = Math.min(1, max / Math.max(cv.width, cv.height)), c = el('canvas', { width: Math.round(cv.width * k), height: Math.round(cv.height * k) }), x = c.getContext('2d'); x.drawImage(cv, 0, 0, c.width, c.height); return { width: c.width, height: c.height, data: x.getImageData(0, 0, c.width, c.height).data }; }
