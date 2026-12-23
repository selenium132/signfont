// Films the real pages for the video: every picture is the built site being used.   node tools/video/capture.mjs
// `capture.mjs rest` keeps the phone take, and films the sample, the front page and the stove again.
// `capture.mjs front` films only the front page again.
// Writes out/video8/cap/<take>/NNNN.jpg and <take>.json: [{ f: file, n: frames it stays (30 a second), x, y: finger, down }]
import fs from 'node:fs'; import { chromium } from 'playwright-core'; import { serve } from '../../test/serve.mjs'; import { build } from '../../test/build.mjs'; import { drawF } from '../../test/hand.mjs'; import { openFont } from '../../src/ui/glyph.js'; import { start } from '../local_backend.mjs';
const O = 'out/video8/cap', dist = 'out/video8/dist', cache = `${process.env.HOME}/Library/Caches/ms-playwright/`, part = ['rest', 'front'].includes(process.argv[2]); if (!part) fs.rmSync(O, { recursive: true, force: true }); fs.mkdirSync(O, { recursive: true });
const be = await start(0, () => {}); await build('.', dist, be.url);
const srv = await serve(dist), base = `http://127.0.0.1:${srv.address().port}/`, b = await chromium.launch({ executablePath: `${cache}chromium_headless_shell-1243/chrome-headless-shell-mac-arm64/chrome-headless-shell` });
const P = JSON.parse(fs.readFileSync('samples/photos.json')).payer, ease = (t) => t * t * (3 - 2 * t);
function camera(p, take, off = false) { // `off` walks through without taking pictures
  if (!off) { fs.rmSync(`${O}/${take}`, { recursive: true, force: true }); fs.mkdirSync(`${O}/${take}`, { recursive: true }); } const log = [], marks = {}; let k = 0, x = 330, y = 560, down = false;
  const c = { log, marks,
    async snap(n = 1) { const f = `${take}/${String(k++).padStart(4, '0')}.jpg`; if (!off) await p.screenshot({ path: `${O}/${f}`, type: 'jpeg', quality: 93 }); log.push({ f, n, x, y, down }); },
    async at(X, Y) { x = X; y = Y; down = true; await c.snap(); down = false; },
    mark(name) { marks[name] = log.reduce((s, l) => s + l.n, 0); },
    async glide(X, Y, n = 14, live = false) { const x0 = x, y0 = y; for (let i = 1; i <= n; i++) { const e = ease(i / n); x = x0 + (X - x0) * e; y = y0 + (Y - y0) * e; if (live) { await p.mouse.move(x, y); await c.snap(); } else log.push({ f: log.at(-1).f, n: 1, x, y, down }); } },
    async tap(sel, n = 14) { const q = await p.locator(sel).first().boundingBox(); await c.glide(q.x + Math.min(q.width / 2, 120), q.y + q.height / 2, n); down = true; log.push({ ...log.at(-1), n: 5, down }); down = false; await p.locator(sel).first().click(); },
    async type(sel, s, per = 3, wipe = true) { if (wipe) await p.fill(sel, ''); await c.snap(5); for (const ch of s) { await p.locator(sel).first().pressSequentially(ch); await p.waitForTimeout(30); await c.snap(per); } },
    async drag(i, X, Y, n = 34) { const q = await p.locator('.corner').nth(i).boundingBox(), st = await p.locator('.stage').boundingBox(), at = await p.evaluate((i) => { const s = document.querySelectorAll('.corner')[i].style; return [parseFloat(s.left) / 100, parseFloat(s.top) / 100]; }, i); await c.glide(q.x + 30, q.y + 30, 12); await p.mouse.move(x, y); await p.mouse.down(); down = true; await c.glide(x + (X - at[0]) * st.width, y + (Y - at[1]) * st.height, n, true); await c.snap(5); await p.mouse.up(); down = false; await c.snap(3); },
    async scroll(Y, n = 16) { const y0 = await p.evaluate(() => scrollY); for (let i = 1; i <= n; i++) { await p.evaluate((v) => scrollTo(0, v), y0 + (Y - y0) * ease(i / n)); await c.snap(); } },
    save() { if (off) return; fs.writeFileSync(`${O}/${take}.json`, JSON.stringify({ log, marks, total: log.reduce((s, l) => s + l.n, 0) })); console.log(take, (log.reduce((s, l) => s + l.n, 0) / 30).toFixed(1), 's', JSON.stringify(marks)); } };
  return c;
}
const secs = async (from, sel, p) => { await p.waitForSelector(sel, { timeout: 60000 }); return (Date.now() - from) / 1000; };

// ---- one take on a phone
const phone = await b.newContext({ viewport: { width: 430, height: 900 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, acceptDownloads: true }), p = await phone.newPage(); p.setDefaultTimeout(12000); p.on('pageerror', (e) => console.log('ERROR', String(e)));
await p.goto(`${base}#photo`); await p.waitForSelector('.drop'); await p.waitForTimeout(800); let c = camera(p, 'phone', part); await c.snap(20);
const lab = await p.locator('label.main').boundingBox(); await c.glide(lab.x + 80, lab.y + 22, 14); c.log.push({ ...c.log.at(-1), n: 6, down: true });
await p.setInputFiles('#file', 'samples/payer.jpg'); await p.waitForSelector('.corner'); await p.waitForTimeout(2500); await c.snap(34); c.mark('rings');
const q = P.from.quad.map(([x, y]) => [x / 1600, y / 885]); for (const i of [0, 1, 2, 3]) await c.drag(i, ...q[i], 30); await c.snap(14);
c.mark('words'); await c.tap('.says'); await c.type('.says', 'doivent payer comptant'); await c.snap(12); let t = Date.now(); await c.tap('.panel .main'); const r1 = Date.now(); await c.snap(1); const readS = await secs(r1, '.found button', p); c.log.at(-1).n = Math.max(12, Math.round(readS * 30)); await p.waitForTimeout(300);
c.mark('letters'); await c.snap(150); c.mark('ask'); await c.glide(...(await p.locator('.found .odd').boundingBox().then((b) => [b.x + b.width / 2, b.y + b.height / 2])), 20); await c.snap(50); await c.tap('.ask button', 20); await p.waitForFunction(() => !document.querySelector('.found .odd')); await c.snap(24);
await c.tap('text=Make the font', 16); const r2 = Date.now(); await c.snap(1); const buildS = await secs(r2, '#photo-view .alphabet', p); c.log.at(-1).n = Math.max(12, Math.round(buildS * 30)); await p.waitForTimeout(400); console.log('read', readS, 's, build', buildS, 's');
c.mark('font'); await c.snap(110); await c.tap('.says', 20); await c.type('.says', 'Closed Sundays', 4); await c.snap(50); await c.type('.says', 'Pies $4.50', 4); await c.snap(60); c.mark('save');
const got = p.waitForEvent('download'); await c.tap('text=Download .ttf', 20); await (await got).saveAs('out/video8/payer.ttf'); await p.waitForTimeout(300); await c.snap(50); c.save();
// ---- what the photo looks like with other words, the page's own "Save the picture as PNG"; then the form for a page
if (!part) { for (const [n, s] of [['open', 'Open 9 to 5'], ['closed', 'Closed Sundays'], ['pies', 'Pies $4.50']]) { await p.fill('.says', s); await p.waitForTimeout(500); const g = p.waitForEvent('download'); await p.click('text=Save the picture as PNG'); await (await g).saveAs(`${O}/pic_${n}.png`); }
  await p.click('text=Give this lettering its own page'); await p.waitForURL(/shelf\.html/); await p.waitForSelector('input[type=email]'); await p.fill('input[type=email]', 'owner@shop.test'); await p.fill('input[type=password]', 'long enough 1'); await p.click('text=Make an account'); await p.waitForSelector('text=See the page'); await p.waitForTimeout(500); await p.screenshot({ path: `${O}/new_full.png`, fullPage: true });
  await p.goto(`${base}#photo`); await p.waitForSelector('.drop'); await p.waitForTimeout(500); await p.locator('.drop').screenshot({ path: `${O}/drop.png` }); }
if (process.argv[2] === 'front') { await front(); await b.close(); process.exit(0); }
await Promise.all([sample(), front(), stove()]);
// ---- the sample: a sign with thick and thin strokes, and the F it does not have
async function sample() {
  const S = JSON.parse(fs.readFileSync('src/ui/sample.json')), v1 = Buffer.from(S.ttf, 'base64'); fs.writeFileSync('out/video8/sample_v1.ttf', v1); const adv = openFont(new Uint8Array(v1)).shape('F').adv;
  const d = await (await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2, acceptDownloads: true })).newPage(); d.setDefaultTimeout(20000); d.on('pageerror', (e) => console.log('ERROR', String(e)));
  await d.goto(`${base}shelf.html#/try`); await d.waitForSelector('text=Redraw the F'); await d.waitForTimeout(500); let c = camera(d, 'painter'); await c.snap(20); await c.tap('text=Redraw the F', 16);
  await d.waitForSelector('dialog[open] .panel-board'); await d.waitForTimeout(200); c.mark('board'); c.box = await d.locator('dialog[open]').boundingBox(); await c.snap(20); let k = 0; await drawF(d, adv, 2, async (x, y) => { if (k++ % 2) return; await c.at(x, y); }); c.mark('drawn'); await d.waitForTimeout(300); await c.snap(50); await c.tap('text=Send it to the shop', 18); c.save();
  await d.waitForSelector('text=A letter came back'); await d.waitForTimeout(400); c = camera(d, 'shop'); await c.snap(130); await c.tap('text=Take it', 24); await d.waitForSelector('text=Download version 2'); await d.waitForTimeout(300); await d.evaluate(() => scrollTo(0, 0)); c.save();
  c = camera(d, 'version2'); await c.snap(50); console.log('sample says:', await d.textContent('main').then((t) => t.match(/[^.]*built version 2[^.]*/)?.[0])); const v2 = d.waitForEvent('download'); await c.tap('text=Download version 2', 20); await (await v2).saveAs('out/video8/sample_v2.ttf'); await c.snap(60); c.save();
}
// ---- the front page
async function front() { const w = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 }), f = await w.newPage(); await f.goto(base); await f.waitForFunction(() => document.documentElement.dataset.ready); await f.waitForTimeout(4000); c = camera(f, 'wall'); await c.snap(105); c.mark('type'); await c.type('#words', 'Fresh pies', 5); await c.snap(90);
  const down = await f.evaluate(() => document.querySelector('.over').getBoundingClientRect().top); for (let i = 1; i <= 30; i++) { await f.evaluate((y) => scrollTo(0, y), down * ease(i / 30)); await c.snap(); } await c.snap(200); c.save(); }
// ---- today's answer to the photograph that fooled it
async function stove() { const o = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 }), g = await o.newPage(); await g.goto(`${base}#photo`); await g.setInputFiles('#file', 'out/wall/pool/C012.jpg'); await g.waitForSelector('.corner'); await g.waitForTimeout(2500); await g.screenshot({ path: `${O}/now_rings.png` }); await g.fill('.says', 'factory outlet'); await g.click('.panel .main'); await g.waitForSelector('.found button'); await g.waitForTimeout(400); await g.screenshot({ path: `${O}/now_stop.png` }); console.log('now:', await g.textContent('.bad')); }
await b.close(); srv.close(); be.server.close(); be.server.closeAllConnections?.(); process.exit(0);
