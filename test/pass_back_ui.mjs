// The shop and the painter raise one font: page up, 9 redrawn with a shaky pointer, taken, downloaded, gone back. Three signs.
//   node test/pass_back_ui.mjs [chrome|webkit] [390|1280] [outdir]      fonts land in out/pass_back for test/check_ttf.py
import fs from 'node:fs'; 
import sharp from 'sharp'; import { chromium, webkit } from 'playwright-core';
import { build } from './build.mjs'; import { serve } from './serve.mjs'; import { draw } from './hand.mjs'; import { start } from '../tools/local_backend.mjs';
const [who = 'chrome', width = '390', out = 'docs/shots/share'] = process.argv.slice(2), W = +width, root = new URL('../', import.meta.url).pathname, fonts = `${root}out/pass_back`;
fs.mkdirSync(out, { recursive: true }); fs.mkdirSync(fonts, { recursive: true });
let bad = 0; const ok = (what, yes, got = '') => { if (!yes) bad++; console.log(`${who} ${W} ${yes ? 'ok  ' : 'FAIL'} ${what}${yes ? '' : `  got: ${JSON.stringify(got)}`}`); };
const sent = [], be = await start(0, (r) => sent.push(r)), dist = `${root}out/back_dist_${be.server.address().port}`;
await build(root, dist, be.url);
const srv = await serve(dist, () => {}), base = `http://127.0.0.1:${srv.address().port}/`, cache = `${process.env.HOME}/Library/Caches/ms-playwright`;
const b = who === 'webkit' ? await webkit.launch() : await chromium.launch({ executablePath: `${cache}/${fs.readdirSync(cache).filter((d) => d.startsWith('chromium_headless')).sort().pop()}/chrome-headless-shell-mac-arm64/chrome-headless-shell` });
const log = [], person = async () => { const c = await b.newContext({ viewport: { width: W, height: W < 800 ? 844 : 900 }, deviceScaleFactor: W < 800 ? 2 : 1, hasTouch: W < 800, isMobile: W < 800 }), p = await c.newPage(); p.setDefaultTimeout(20000); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && log.push(m.text())); p.on('pageerror', (e) => log.push(String(e))); return p; };
const shot = (p, n, full = true) => p.screenshot({ path: `${out}/${n}_${W}${who === 'webkit' ? '_webkit' : ''}.png`, fullPage: full }), wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const signs = JSON.parse(fs.readFileSync(`${root}src/ui/signs.json`));

try {
  const ann = await person(), bob = await person(); let account = false;
  for (const [i, name] of ['rooms', 'soup', 'private'].entries()) {
    const q = signs.find((s) => s.name === name), ttf = fs.readFileSync(`${root}public/signs/${name}.ttf`), xs = q.quad.map((c) => c[0]), ys = q.quad.map((c) => c[1]), left = Math.max(0, Math.round(Math.min(...xs))), top = Math.max(0, Math.round(Math.min(...ys)));
    const photo = `${root}public/signs/${name}.webp`, m = await sharp(photo).metadata(), jpg = await sharp(photo).extract({ left, top, width: Math.min(m.width - left, Math.round(Math.max(...xs)) - left), height: Math.min(m.height - top, Math.round(Math.max(...ys)) - top) }).jpeg().toBuffer();
    await ann.goto(`${base}shelf.html#/x${i}`); await ann.waitForFunction(() => document.querySelector('h1'));
    await ann.evaluate(({ ttf, jpg, how }) => new Promise((ok) => { const un = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), o = indexedDB.open('signfont', 1); o.onupgradeneeded = () => o.result.createObjectStore('hand'); o.onsuccess = () => { const t = o.result.transaction('hand', 'readwrite'); t.objectStore('hand').put({ ttf: un(ttf).buffer, how, words: 'Open 9 to 5', picture: un(jpg) }, 'last'); t.oncomplete = () => { o.result.close(); ok(); }; }; }), { ttf: ttf.toString('base64'), jpg: jpg.toString('base64'), how: q.how });
    await ann.goto(`${base}shelf.html#/new`); if (!account) { await ann.fill('input[type=email]', 'ann@shop.test'); await ann.fill('input[type=password]', 'long enough 1'); await ann.click('text=Make an account'); account = true; }
    await ann.waitForSelector('.with-picture'); ok(`${name}: the picture is left out unless ticked`, !(await ann.isChecked('.with-picture input'))); if (!i) await shot(ann, '1_new'); if (i === 1) await ann.check('.with-picture input');
    await ann.fill('input[autocomplete=organization]', `Shop ${name}`); await ann.click('text=See the page'); await ann.waitForSelector('text=Only you can see this page');
    const row = JSON.parse(sent.filter((r) => r.method === 'POST' && r.url.startsWith('/rest/shelf')).at(-1).raw), post = [row].flat()[0]; ok(`${name}: and only then sent`, i === 1 ? !!post.picture : post.picture === null);
    await ann.check('.tick input'); await ann.click('text=Make the link work'); await ann.waitForSelector('text=Send this link to your sign painter'); if (!i) await shot(ann, '2_up');
    const id = ann.url().split('/').at(-1), key = (await be.db.query('select key from public.links where shelf_id = $1 and n = 1', [id])).rows[0].key;

    await bob.goto(`${base}shelf.html#/s/${id}`); await bob.waitForSelector('.specimen'); await bob.waitForSelector(`h1:has-text("Shop ${name}")`); ok(`${name}: without the key there is nothing to redraw`, !(await bob.locator('button.cell').count()));
    await bob.goto(`${base}shelf.html#/s/${id}/${key}`); await bob.waitForSelector('button.cell'); if (!i) await shot(bob, '3_painter'); ok(`${name}: no sideways scroll`, (await wide(bob)) <= 0, await wide(bob));
    const before = sent.length; await bob.click('button.cell[aria-label^="Redraw 9"]'); await bob.waitForSelector('dialog[open] .panel-board'); const w = { rooms: 200, soup: 330, private: 230 }[name]; await draw(bob, w, i + 1);
    await bob.waitForSelector('figcaption:has-text("With your 9")'); if (i) await bob.fill('.redraw .who input', 'Rosa'); else { await bob.click('text=Send it to the shop'); ok('a name is asked for', /name first/.test(await bob.textContent('.redraw .oops'))); await bob.fill('.redraw .who input', 'Rosa'); }
    await shot(bob, `4_drawing_${name}`, false); await bob.click('text=Send it to the shop'); await bob.waitForSelector('text=Your 9 is with the shop'); const letter = sent.slice(before).find((r) => r.url.endsWith('/fix_send')); ok(`${name}: what is sent is one outline and a name`, letter.raw.length < 6000 && Object.keys(JSON.parse(letter.raw)).sort().join() === 'char_,glyph_,id_,key_,name_,sender_', letter.raw.length);

    await ann.waitForSelector('text=A letter came back'); ok(`${name}: it reaches the shop’s open page by itself`, true); await shot(ann, `5_compare_${name}`); const tall = await ann.$$eval('.waiting .panel-board svg', (l) => l.map((e) => e.getBoundingClientRect().height)); ok(`${name}: before and after are the same size`, tall.length === 2 && Math.abs(tall[0] - tall[1]) < 0.1, tall); ok(`${name}: no sideways scroll for the shop`, (await wide(ann)) <= 0, await wide(ann));
    await ann.click('text=Take it'); await ann.waitForSelector('text=Download version 2'); await bob.waitForSelector('text=The shop took your 9'); await bob.waitForSelector('text=Download version 2'); ok(`${name}: the painter’s page turns to version 2 by itself`, true);
    if (!i) { await shot(bob, '6_version2'); await shot(ann, '7_shop_version2'); }
    const [d] = await Promise.all([bob.waitForEvent('download'), bob.click('text=Download version 2')]); const f = `${fonts}/${name}_v2.ttf`; fs.copyFileSync(await d.path(), f); ok(`${name}: the browser’s font checker takes it`, d.suggestedFilename() === `shop-${name}-v2.ttf`, d.suggestedFilename());
    if (!i) { await ann.click('text=Go back to version 1'); await ann.waitForSelector('text=Go back to version 2'); await bob.waitForSelector('text=Download the font'); ok('gone back: the link gives version 1 again', Buffer.from((await be.db.query('select ttf from public.shelf where id = $1', [id])).rows[0].ttf, 'base64').equals(ttf)); }
    if (i === 2) { await bob.click('button.cell[aria-label^="Redraw 9"]'); await draw(bob, w, 9); await bob.click('text=Send it to the shop'); await bob.waitForSelector('text=Your 9 is with the shop'); await ann.waitForSelector('text=A letter came back'); await ann.goto(`${base}shelf.html#/mine`); await ann.waitForSelector('text=1 letter came back'); await shot(ann, '8_mine'); await ann.goBack(); await ann.click('text=Keep my 9'); await bob.waitForSelector('text=The shop kept its own 9'); ok('left: the painter is told', true);
      await ann.click('text=Add a link for another painter'); await ann.waitForSelector('text=Copy link 2'); ok('the shop has a second link', (await ann.locator('text=/^Copy link/').count()) === 2); await shot(ann, '9_links'); await ann.click('text=Change link 1'); await ann.waitForSelector('text=Copy the new one'); await bob.click('button.cell[aria-label^="Redraw 8"]'); await draw(bob, w, 3); await bob.click('text=Send it to the shop'); await bob.waitForSelector('text=no longer takes letters'); ok('an old link is told so', true); }
  }
  const asked = log.filter((t) => !/willReadFrequently|status of 400|no_key|Refused to apply a stylesheet/.test(t)); ok('no errors in the console', !asked.length, [...new Set(asked)].slice(0, 5));
} catch (e) { bad++; console.log(who, W, 'STOPPED', String(e).slice(0, 600)); console.log(log.slice(-5)); }
await b.close(); srv.close(); srv.closeAllConnections(); be.server.close(); be.server.closeAllConnections(); fs.rmSync(dist, { recursive: true, force: true });
console.log(`${who} ${W}: ${bad ? `${bad} failed` : 'all ok'}`); process.exit(bad ? 1 : 0);
