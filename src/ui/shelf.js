// The shelf: pages that shop owners chose to show. #/s/<id>/<key> one page (the key lets letters be redrawn), # the list, #/new put yours up, #/mine, #/check for the person who checks.
import { createClient } from '@aws-amplifygen3/backend-client-js';
import { el } from './letters.js'; import { tidy, has } from './paint.js'; import { take, drop } from './handoff.js';
import { fontWith, byHand } from './fontwith.js';
import { openFont, coloursOf, dress, letterGrid, drawingBoard, panel, waitingList, versionList, sender } from './passback.js';
import FIRST from './shelf_first.json'; // the sample pages, shown while the database wakes up (tools/shelf_first.mjs)
const URL_ = import.meta.env.AMPLIFY_BACKEND_URL, KEY = import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY, view = document.querySelector('#view'), PAGE = 12;
let be; const api = () => (be ||= createClient(URL_, KEY));

const SAY = {
  bad_font: 'That font file is damaged, so the shelf did not take it. Make the font again.',
  no_key: 'This link no longer takes letters. Ask the shop for its newest link.',
  bad_shape: 'That drawing could not be made into a letter. Start again with one clear stroke.',
  no_letter: 'This font does not have that letter.',
  name_needed: 'Put a name, not an address.',
  name_poses: 'That name could be taken for someone else’s. Use your own, in one alphabet.',
  limit_links: 'A page has four links at most.',
  name_refused: 'The shelf does not take that name.',
  limit_waiting: 'Six letters from this link are waiting for the shop already. Let them look first.',
  limit_fixes: 'This link has sent all it can today. Come back tomorrow.',
  limit_takes: 'This font has changed forty times today. Come back tomorrow.',
  not_waiting: 'That letter is no longer waiting.',
  moved_on: 'The page changed in another window. Look at it again first.',
  words_refused: 'The shelf does not take one of those words. Change the shop, the town or the words.', bad_file: 'That font or picture could not be read. Make the font again.', limit_own: 'You have 12 pages, which is the most one person can keep. Delete one first.', limit_day: 'That was your sixth page today. Come back tomorrow.', limit_site: 'The shelf has taken all it can today. Come back tomorrow.', limit_full: 'The shelf is full. Your font is still on this device: download it from the photo page.', limit_reports: 'Too many reports today. Try again tomorrow.', not_there: 'That page is no longer up.', not_yours: 'That page is not yours, or it is already up.',
  INVALID_EMAIL_OR_PASSWORD: 'That email and password do not go together.', USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'There is already an account with that email. Sign in instead.', PASSWORD_TOO_SHORT: 'Use at least 10 characters for the password.', INVALID_EMAIL: 'That does not look like an email address.', INVALID_TOKEN: 'That link has been used or is too old. Ask for a new one.', over_request_rate_limit: 'Too many tries. Wait a minute.' };
const plain = (e) => SAY[e.message] || SAY[e.code] || (e.code === 'VALIDATION_ERROR' && /email/i.test(e.message) ? SAY.INVALID_EMAIL : '') || (e.code === '23514' ? 'Something is too long or too large for the shelf.' : 'The shelf does not answer. Nothing was lost. Try again in a moment.');
/** Every answer of the SDK is { data, error }. */
const get = async (p) => { const { data, error } = await p; if (error) { console.warn(error.code, error.message); throw new Error(plain(error)); } return data; };
const me = async () => (await get(api().auth.getSession())).session?.user;

const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), b64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = no; r.readAsDataURL(blob); });
let made = [], faces = 0; const keep = (b, type) => { const u = URL.createObjectURL(new Blob([b], { type })); made.push(u); return u; };
/** A font from the shelf is a stranger's file: it is offered for download only after the browser's own font checker has taken it. */
async function face(ttf) { const url = keep(bytes(ttf), 'font/ttf'), family = `shelf-${++faces}`, f = new FontFace(family, `url(${url})`); document.fonts.add(await f.load()); return { family: `"${family}"`, url }; }
const named = (r) => r.shop || `“${r.words}”`, where = (r) => [r.shop && r.town ? r.town : '', !r.shop ? r.town : ''].join('');
const btn = (textContent, onclick, className = 'plain') => el('button', { type: 'button', className, textContent, onclick }), link = (href, textContent, className = '') => el('a', { href, textContent, className }), oops = () => el('p', { className: 'oops', role: 'alert' });
/** Run a job from a button: one at a time, with its trouble said next to it. */
const job = (b, err, f) => async (e) => { e?.preventDefault?.(); if (b.disabled) return; b.disabled = true; err.textContent = ''; try { await f(); } catch (x) { err.textContent = x.message; } b.disabled = false; };

/** The words on the sign's colours, set in the font itself. `typed` survives a redraw of the page. */
async function sheet(r, typed) {
  const f = await face(r.ttf), how = r.letters, chars = new Set(how.sign + how.parts + how.pen + Object.keys(how.hand || {}).join(''));
  const says = el('input', { type: 'text', maxLength: 60, value: typed ?? r.words, autocomplete: 'off', spellcheck: false }), out = dress(el('p', { className: 'specimen' }), how), miss = el('p', { role: 'status' });
  out.style.fontFamily = `${f.family}, monospace`;
  const draw = () => { const t = tidy(says.value), none = [...new Set(t)].filter((c) => !has(chars, c)); out.textContent = t; miss.textContent = none.length ? `This lettering has no ${none.join(' ')}.` : ''; };
  says.addEventListener('input', draw); draw();
  const stem = (r.shop || 'sign').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'sign';
  return { says, out, miss, url: f.url, file: `${stem}${r.version > 1 ? `-v${r.version}` : ''}.ttf` };
}
const STATE = { draft: 'Only you can see this page.', open: 'Send this link to your sign painter. They can try your words, redraw a letter and download the font. The page is not in the public list until a person has checked it.', held: 'A person needs to look at this page first. The link does not open for others yet.', listed: 'The page is in the public list. Only people with this link can redraw letters.', refused: 'This page was not accepted. Only you can see it.' };
const linkOf = (r, key) => `${location.origin}${location.pathname}#/s/${r.id}/${key}`;
const when = (rows, c) => rows.filter((x) => x.char === c).at(-1);

/** Above the page, for its owner: what state it is in, the link, and the way out. */
function ownerBox(r, again) {
  const err = oops(), said = el('span', { role: 'status' }), live = ['open', 'listed'].includes(r.state), box = el('div', { className: 'state' }, el('p', { textContent: STATE[r.state] }));
  const many = r.links?.length > 1, rows = (r.links || []).map((l) => {
    const copy = btn(many ? `Copy link ${l.n}` : 'Copy the link', async () => { try { await navigator.clipboard.writeText(linkOf(r, l.key)); said.textContent = 'Copied.'; } catch { said.textContent = linkOf(r, l.key); } }, 'main');
    const renew = btn(many ? `Change link ${l.n}` : 'Change the link', () => {}); renew.title = 'The old link still opens the page but takes no more letters.';
    renew.onclick = job(renew, err, async () => { l.key = await get(api().rpc('key_new', { id_: r.id, n_: l.n })); said.textContent = 'Changed. The old link still opens the page but takes no more letters. Copy the new one.'; });
    return el('div', { className: 'acts' }, copy, renew);
  });
  const more = btn('Add a link for another painter', () => {}); more.onclick = job(more, err, async () => { await get(api().rpc('link_add', { id_: r.id })); await again(); });
  const del = btn('Delete this page', () => {}); let sure = false;
  del.onclick = async () => {
    if (!sure) { sure = true; del.textContent = 'Press again to delete it for good'; return; }
    await job(del, err, async () => { await get(api().from('shelf').delete().eq('id', r.id).select('id')); location.hash = '#/mine'; })();
  };
  if (r.state === 'draft') {
    const ok = el('input', { type: 'checkbox' }), up = btn('Make the link work', () => {}, 'main');
    up.onclick = job(up, err, async () => { if (!ok.checked) throw new Error('Tick the box first.'); await get(api().rpc('shelf_publish', { id_: r.id, rights: true })); await again(); });
    box.append(el('label', { className: 'tick' }, ok, 'This is my sign, or its owner said I may share its lettering.'), el('div', { className: 'acts' }, up, del), err);
  } else {
    if (live && r.reported) box.append(el('p', { textContent: `Someone reported this page. A person will look at it. The link still works${r.covered ? ', but until then only you see the picture' : ''}.` }));
    box.append(...(live ? rows : []), el('div', { className: 'acts' }, ...(live && r.links.length < 4 ? [more] : []), del, said), err);
  }
  return box;
}
function reportBox(r) {
  const say = el('details', { className: 'report' }, el('summary', { textContent: 'Report this page' })), reasons = [['mine', 'The sign or lettering is my work'], ['rude', 'It is offensive'], ['person', 'It shows a person or private details'], ['other', 'Something else']];
  const why = el('select', {}, ...reasons.map(([value, textContent]) => el('option', { value, textContent }))), note = el('textarea', { rows: 3, maxLength: 300 }), err = oops(), send = btn('Send the report', () => {}, 'main');
  send.onclick = job(send, err, async () => { await get(api().rpc('shelf_report', { id_: r.id, reason_: why.value, note_: note.value })); say.replaceChildren(el('p', { role: 'status', textContent: 'Thank you. A person will look at this page.' })); });
  say.append(el('div', { className: 'fields' }, el('label', {}, 'What is wrong?', why), el('label', {}, 'Anything the person checking should know', note), err, send));
  return say;
}
/** What became of the letters sent from this browser. */
function sentNews(sent) {
  const last = [...new Set(sent.map((q) => q.char))].map((c) => when(sent, c)); if (!last.length) return null;
  const say = { waiting: (q) => `Your ${q.char} is with the shop. This page changes when they answer.`, taken: (q) => `The shop took your ${q.char}. It went into version ${q.version}.`, left: (q) => `The shop kept its own ${q.char}.` };
  return el('ul', { className: 'news', role: 'status' }, ...last.slice(-4).map((q) => el('li', { textContent: say[q.state](q) })));
}
/** Ask every few seconds whether the other side did something. Amplify has no push; a hidden or forgotten tab stops asking. */
let asking; function watch(id, was, changed) {
  clearInterval(asking); const from = Date.now(), at = location.hash, key = (p) => JSON.stringify(p); let busy = false;
  asking = setInterval(async () => {
    if (location.hash !== at || Date.now() - from > 20 * 60000) return clearInterval(asking);
    if (busy || document.hidden || document.querySelector('dialog[open]')) return;
    busy = true; const { data } = await api().rpc('shelf_pulse', { id_: id, sender_: sender() }); busy = false;
    if (data && key(data) !== key(was) && location.hash === at && !document.querySelector('dialog[open]')) { clearInterval(asking); changed(); }
  }, 4000);
}

/**
 * The sample, for one person to work from both sides. What they draw lives in this variable. The font is made by the
 * database, by the same function as on a shop's page, and handed back without being stored. When the database is busy or
 * does not answer, the browser makes the same bytes itself and the page says so: nobody can close the sample for others.
 * versions: [{ n, ttf, letters, char, name, drawn, here }], drawn = every letter that went into it
 */
const later = (ms) => new Promise((_, no) => setTimeout(() => no(new Error('slow')), ms));
async function build(first, drawn) {
  const here = async () => { let f = bytes(first.ttf), letters = first.letters; drawn.forEach((x, i) => { f = fontWith(f, x.char, x.glyph, i + 2); letters = byHand(letters, x.char, x.name); }); return { ttf: await b64(new Blob([f])), letters, here: true }; };
  if (!URL_ || drawn.length > 6) return here();
  try { const { data, error } = await Promise.race([api().rpc('sample_take', { letters_: drawn }), later(5000)]); if (error) throw error; return data; }
  catch (e) { if (['bad_shape', 'name_needed', 'name_refused', 'name_poses'].includes(e.message)) throw new Error(plain(e)); console.info('sample made here:', e.message); return here(); }
}
let sample; async function trySample() {
  if (!sample) { const s = (await import('./sample.json')).default; sample = { words: s.words, at: 1, sent: null, versions: [{ n: 1, ttf: s.ttf, letters: s.letters, drawn: [] }] }; }
  const { words, sent, versions } = sample, now = versions.find((v) => v.n === sample.at), font = openFont(bytes(now.ttf)), step = sent ? 2 : now.n > 1 ? 3 : 1, again = () => show({ stay: true, top: true });
  const draw = (char) => drawingBoard({ font, char, words, colours: now.letters, version: now.n, painter: 'the painter', send: async (glyph, name) => { sample.sent = { id: 1, char, name, glyph }; await again(); } });
  const take = async (x) => {
    const drawn = [...now.drawn, { char: x.char, name: x.name, glyph: x.glyph }], r = await build(versions[0], drawn), n = versions.length + 1;
    versions.push({ n, ttf: r.ttf, letters: r.letters, char: x.char, name: x.name, drawn, here: r.here }); Object.assign(sample, { at: n, sent: null }); await again();
  };
  const steps = el('ol', { className: 'sides' }, ...['You are the painter', 'You are the shop', 'The new font'].map((t, i) => { const li = el('li', { textContent: t }); if (i + 1 === step) li.setAttribute('aria-current', 'step'); return li; }));
  const grid = el('section', { className: 'letters' }, el('h2', { textContent: 'Or tap any other letter' }), letterGrid(font, now.letters, new Set(), draw));
  const about = el('p', { className: 'sample-note', textContent: 'In this sample the next visitor starts from version 1. On a shop’s own page the painter and the shop each have their own screen, only the shop can take a letter, and every version is saved.' });
  const photo = el('figure', { className: 'made old-sign' }, el('img', { className: 'sent', src: 'signs/grocery-line.webp', width: 402, height: 122, alt: 'A cream sign with blue lettering, thick on one side and thin on the other: Grocery' }), el('figcaption', {}, 'The old sign. Photo: David Wu, 2006, public domain, ', link('https://commons.wikimedia.org/wiki/File:Arch_Cape_General_Store,_Arch_Cape,_Oregon.JPG', 'Wikimedia Commons'), '.'));
  let body;
  if (step === 1) body = [photo, el('p', { className: 'invite', textContent: 'The shop wants a second sign that says COFFEE. The old sign has no F, so the computer drew one, and it does not fit. Draw a better one.' }), panel(font, words, now.letters), el('p', { className: 'acts' }, btn('Redraw the F', () => draw('F'), 'main')), grid];
  if (step === 2) body = [waitingList({ font, fixes: [sent], words, colours: now.letters, version: now.n, take, leave: async () => { sample.sent = null; await again(); } })];
  if (step === 3) {
    const x = await sheet({ ttf: now.ttf, letters: now.letters, words, version: now.n, shop: 'sample' });
    const restart = btn('Start again', () => { sample = null; again(); });
    body = [photo, el('p', { className: 'invite', role: 'status', textContent: now.here ? `The database is busy, so your browser checked the ${now.char} and built version ${now.n} by the same steps. On a shop’s own page only the database can.` : `The database checked the ${now.char} and built version ${now.n} of the font.` }), el('label', { className: 'try' }, 'Type the words for the new sign', x.says), x.miss, x.out,
      el('p', { className: 'acts' }, el('a', { className: 'main', href: x.url, download: x.file, textContent: `Download version ${now.n} (.ttf)` }), restart, link('./#photo', 'Do it with your own sign')), grid];
  }
  const list = versions.length > 1 && step !== 2 ? versionList(versions.toReversed(), now.n, async (n) => { sample.at = n; await again(); }) : null;
  return [el('h1', { textContent: 'Be the painter, then the shop' }), steps, ...body, list, about].filter(Boolean);
}

/** The boards hang in rows of one height, like the signs on the front page: each takes width by its own shape. */
const cards = (rows) => el('ul', { className: 'cards' }, ...rows.map((r) => {
  const li = el('li', {}); let top; if (r.picture) { top = el('img', { src: keep(bytes(r.picture), 'image/jpeg'), alt: `“${r.words}”`, onload: () => li.style.setProperty('--shape', top.naturalWidth / top.naturalHeight) }); } else { top = el('p', { className: 'own-words', textContent: r.words }); face(r.ttf).then((f) => { top.style.fontFamily = f.family; }, () => {}); }
  li.append(el('a', { href: `#/s/${r.id}` }, top, el('strong', { textContent: named(r) }), where(r))); return li;
}));
function listHead(rows, before) {
  const top = el('p', { textContent: rows.length || before ? `Open one and type your own words.${rows.some((r) => r.shop.startsWith('Sample: ')) ? ' The pages marked Sample were made by Signfont from free photographs.' : ''}` : 'Nothing is on the shelf yet.' }); top.dataset.top = 1;
  const go = el('p', { className: 'acts' }, link('./#photo', 'Make a font from your sign', 'go'), link('#/try', 'Try both sides with a sample, no account')); go.dataset.top = 1;
  return [el('h1', { textContent: 'Lettering from shop signs' }), top, go];
}

const pages = {
  try: trySample,
  async list(_, before) {
    let q = api().from('shelf').select('id,shop,town,words,ttf,picture,published_at').order('published_at', { ascending: false }).limit(PAGE); if (before) q = q.lt('published_at', before);
    const rows = await get(q), ul = cards(rows);
    const more = rows.length === PAGE && btn('Show more', async () => { const n = await pages.list(null, rows.at(-1).published_at); more.replaceWith(...n.filter((x) => x.tagName !== 'H1' && !x.dataset?.top)); });
    return [...listHead(rows, before), ul, more].filter(Boolean);
  },
  async s(id, key, typed) {
    const r = /^[0-9a-f-]{36}$/.test(id) && await get(api().rpc('shelf_page', { id_: id, key_: key || null }));
    if (!r) return [el('h1', { textContent: 'This page is not up' }), el('p', { textContent: 'It was taken down, or it is waiting to be checked. Ask the shop that sent you the link.' }), el('p', { className: 'acts' }, link('#', 'See the shelf'))];
    document.title = `${named(r)}: sign lettering`;
    const live = ['open', 'listed'].includes(r.state), key_ = r.links?.[0].key || key, redraw = live && (r.redraw || r.mine), x = await sheet(r, typed), font = openFont(bytes(r.ttf));
    const pulse = await get(api().rpc('shelf_pulse', { id_: id, sender_: sender() })) || { sent: [], waiting: null };
    const fixes = r.mine && pulse.waiting?.length ? (await get(api().from('fixes').select('id,char,glyph,name,base,link').eq('shelf_id', id).eq('state', 'waiting').order('id'))).map((q) => ({ ...q, by: r.links.length > 1 ? `, through link ${q.link}` : '' })) : [];
    const again = () => show({ stay: true, typed: x.says.value }), words = () => tidy(x.says.value) || r.words;
    watch(id, pulse, again);

    const open = redraw && ((char) => drawingBoard({ font, char, words: words(), colours: r.letters, version: r.version, send: async (glyph_, name_) => {
      await get(api().rpc('fix_send', { id_: id, key_, sender_: sender(), name_, char_: char, glyph_ })); await again();
    } }));
    const pending = new Set([...pulse.sent.filter((q) => q.state === 'waiting'), ...fixes].map((q) => q.char));
    const grid = el('section', { className: 'letters' }, el('h2', { textContent: redraw ? 'Tap a letter to redraw it' : 'Where each letter came from' }), letterGrid(font, r.letters, pending, open));
    const seen = (f) => async (a) => { try { await f(a); } catch (e) { if (e.message !== SAY.moved_on) throw e; } await again(); }; // someone moved on: show the page as it is now
    const back = fixes.length ? waitingList({ font, fixes, words: r.words, colours: r.letters, version: r.version,
      take: seen((q) => get(api().rpc('fix_take', { id_: id, fix_: q.id, seen_: r.version }))), leave: seen((q) => get(api().rpc('fix_leave', { id_: id, fix_: q.id }))) }) : null;
    const versions = r.history.length > 1 ? versionList(r.history, r.version, r.mine && r.state !== 'refused' ? seen((n_) => get(api().rpc('version_use', { id_: id, n_, seen_: r.version }))) : null) : null;
    const dl = el('a', { className: 'main', href: x.url, download: x.file, textContent: r.version > 1 ? `Download version ${r.version} (.ttf)` : 'Download the font (.ttf)' });
    const picture = r.picture ? el('figure', { className: 'made' }, el('img', { className: 'sent', src: keep(bytes(r.picture), 'image/jpeg'), alt: `The sign, repainted to read ${r.words}` }), r.history.length > 1 ? el('figcaption', { textContent: 'The sign, painted with version 1.' }) : null) : null;
    const invite = redraw && !r.mine ? el('p', { className: 'invite', textContent: `${r.shop || 'The shop'} is making a font from its old sign and asks for your hand. Redraw any letter that looks wrong. If the shop takes it, it goes into the font at this link.` }) : null;
    const type = el('label', { className: 'try' }, 'Type the words for the new sign', x.says);
    return [el('h1', { textContent: named(r) }), where(r) ? el('p', { textContent: where(r) }) : null, r.mine ? ownerBox(r, again) : null, invite, sentNews(pulse.sent), back, type, x.miss, x.out, el('p', { className: 'acts' }, dl), grid, versions, picture, r.mine ? null : reportBox(r)].filter(Boolean);
  },
  async new() {
    const h = await take(); if (!h) return [el('h1', { textContent: 'Make the font first' }), el('p', { textContent: 'The shelf takes a font made on the photo page of this browser.' }), el('p', { className: 'acts' }, link('./#photo', 'Make a font from your sign', 'go'))];
    if (!(await me())) return signIn('Sign in to put your sign up', 'An account lets you delete the page later. Your font waits on this device.');
    const shop = el('input', { type: 'text', maxLength: 60, autocomplete: 'organization' }), town = el('input', { type: 'text', maxLength: 60, autocomplete: 'address-level2' }), pic = el('input', { type: 'checkbox' }), err = oops(), go = btn('See the page', () => {}, 'main');
    const f = el('form', { className: 'fields' }, el('label', {}, 'Shop', el('small', { textContent: 'You can leave this empty.' }), shop), el('label', {}, 'Town', el('small', { textContent: 'You can leave this empty.' }), town), h.picture ? el('div', { className: 'with-picture' }, el('img', { src: keep(h.picture, 'image/jpeg'), alt: `Your sign, repainted to read ${h.words}` }), el('label', { className: 'tick' }, pic, el('span', {}, 'Put this picture on the page', el('small', { textContent: 'If you do, anyone who opens the link sees it.' })))) : null, err, go);
    f.onsubmit = go.onclick = job(go, err, async () => { const row = { shop: tidy(shop.value), town: tidy(town.value), words: h.words, letters: { ...h.how, ...(h.picture ? await coloursOf(h.picture).catch(() => ({})) : {}) }, ttf: await b64(new Blob([h.ttf])), picture: h.picture && pic.checked ? await b64(new Blob([h.picture])) : null }, [r] = await get(api().from('shelf').insert(row).select('id')); await drop(); location.hash = `#/s/${r.id}`; });
    return [el('h1', { textContent: 'Put your sign on the shelf' }), el('p', { textContent: `The font will be sent${h.picture ? ' with the sign’s two colours. The picture stays here unless you tick it' : ''}. Your photo stays on this device.` }), f];
  },
  async mine() {
    const u = await me(); if (!u) return signIn('Sign in to see your pages'); const rows = await get(api().rpc('shelf_mine')), out = btn('Sign out', async () => { await api().auth.signOut(); show(); });
    return [el('h1', { textContent: 'Your pages' }), rows.length ? el('ul', { className: 'mine' }, ...rows.map((r) => el('li', {}, link(`#/s/${r.id}`, named(r)), r.waiting ? el('strong', { textContent: r.waiting === 1 ? '1 letter came back' : `${r.waiting} letters came back` }) : null, el('span', { textContent: { draft: 'Draft', open: 'Link works', held: 'Waiting to be checked', listed: 'On the shelf', refused: 'Not accepted' }[r.state] })))) : el('p', { textContent: 'You have no pages yet.' }), el('p', { className: 'acts' }, link('./#photo', 'Make a font from your sign'), out, el('span', { textContent: u.email || '' }))];
  },
  async check() {
    if (!(await me())) return signIn('Sign in to check pages'); let rows; try { rows = await get(api().rpc('shelf_queue')); } catch { return [el('h1', { textContent: 'This page is for the person who checks the shelf' })]; }
    return [el('h1', { textContent: rows.length ? `${rows.length} to check` : 'Nothing to check' }), ...rows.map((r) => { const err = oops(), big = el('p', { className: 'specimen', textContent: r.words }), d = el('section', { className: 'check' }, el('h2', { textContent: named(r) }), el('p', { textContent: [where(r), r.state === 'held' ? 'Link closed' : 'Link open', r.flagged ? 'Doubtful word' : ''].filter(Boolean).join('. ') }), r.picture ? el('img', { className: 'sent', src: keep(bytes(r.picture), 'image/jpeg'), alt: '' }) : null, big, ...r.reports.map((q) => el('p', { textContent: `Reported (${q.reason}): ${q.note || 'no note'}` })), err);
      face(r.ttf).then((f) => { big.style.fontFamily = f.family; }, () => { err.textContent = 'The browser refuses this font file.'; }); const act = (t, v, c) => { const b = btn(t, () => {}, c); b.onclick = job(b, err, async () => { await get(api().rpc('shelf_decide', { id_: r.id, verdict: v, seen_: r.version })); d.remove(); }); return b; }; d.append(el('div', { className: 'acts' }, act('Put on the shelf', 'listed', 'main'), act('Refuse', 'refused'))); return d; })];
  },
};
function signIn(title, why) {
  let make = true; const email = el('input', { type: 'email', autocomplete: 'email' }), pass = el('input', { type: 'password', autocomplete: 'new-password' }), err = oops(), hint = el('small'), go = btn('', () => {}, 'main'), other = btn('', () => { make = !make; words(); }), lost = btn('I forgot my password', () => {});
  const words = () => { go.textContent = make ? 'Make an account' : 'Sign in'; other.textContent = make ? 'I have an account' : 'I am new here'; hint.textContent = make ? 'At least 10 characters.' : ''; pass.autocomplete = make ? 'new-password' : 'current-password'; lost.hidden = make; }; words();
  const f = el('form', { className: 'fields' }, el('label', {}, 'Email', el('small', { textContent: 'Never shown on your page.' }), email), el('label', {}, 'Password', hint, pass), err, el('div', { className: 'acts' }, go, other, lost));
  f.onsubmit = go.onclick = job(go, err, async () => { const who = { email: email.value.trim(), password: pass.value }; if (!who.email || !who.password) throw new Error('Fill in both.'); await get(make ? api().auth.signUp.email({ ...who, name: 'Shop' }) : api().auth.signIn.email(who)); await show(); });
  lost.onclick = job(lost, err, async () => { if (!email.value.trim()) throw new Error('Type your email first.'); await get(api().auth.requestPasswordReset({ email: email.value.trim(), redirectTo: `${location.origin}${location.pathname}` })); err.textContent = 'If there is an account with that email, a link is on its way.'; });
  return [el('h1', { textContent: title }), why ? el('p', { textContent: why }) : null, f].filter(Boolean);
}
function newPassword(token) {
  const pass = el('input', { type: 'password', autocomplete: 'new-password' }), err = oops(), go = btn('Save the password', () => {}, 'main'), f = el('form', { className: 'fields' }, el('label', {}, 'New password', el('small', { textContent: 'At least 10 characters.' }), pass), err, go);
  f.onsubmit = go.onclick = job(go, err, async () => { await get(api().auth.resetPassword({ token, newPassword: pass.value })); history.replaceState(null, '', `${location.pathname}#/mine`); await show(); }); return [el('h1', { textContent: 'Choose a new password' }), f];
}
let turn = 0;
async function show({ stay = false, top = false, typed } = {}) {
  const my = ++turn, [, name = '', id = '', key = ''] = location.hash.split('/'), token = new URLSearchParams(location.search).get('token'), old = made; made = []; document.title = 'The shelf: Signfont';
  const list = !token && (!Object.hasOwn(pages, name) || name === 'list'), wait = (t) => el('p', { role: 'status', className: 'wait', textContent: t });
  if (!stay) view.replaceChildren(...(list && URL_ && FIRST.length ? [...listHead(FIRST), wait('Looking for newer pages…'), cards(FIRST)] : [wait('Opening…')]));
  const slow = setTimeout(() => { if (my === turn && !list && !stay) view.querySelector('.wait')?.replaceChildren('Opening… The shelf sleeps when nobody uses it. Waking it takes a few seconds.'); }, 1500); let kids;
  if (!URL_ && name !== 'try') kids = [el('h1', { textContent: 'The shelf is not connected' }), el('p', { textContent: 'This copy of Signfont was built without its server. Making a font works without it.' }), el('p', { className: 'acts' }, link('./', 'Back to the signs'))];
  else try { kids = token ? newPassword(token) : await (Object.hasOwn(pages, name) && name !== 'list' ? pages[name](id, key, typed) : pages.list()); } catch (e) { console.warn(e); kids = [el('h1', { textContent: 'The shelf could not be opened' }), el('p', { role: 'alert', textContent: SAY_ALL.has(e.message) ? e.message : 'The shelf does not answer. Try again in a moment.' }), el('p', { className: 'acts' }, btn('Try again', () => show(), 'main'), link('./', 'Back to the signs'))]; }
  clearTimeout(slow); old.forEach((u) => URL.revokeObjectURL(u)); if (my !== turn) return; view.replaceChildren(...kids); if (!stay) { view.focus({ preventScroll: true }); scrollTo(0, 0); } else if (top) scrollTo(0, 0); view.dataset.at = location.hash || '#';
}
const SAY_ALL = new Set(Object.values(SAY)); addEventListener('hashchange', () => show()); show();
