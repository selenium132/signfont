// Drive the built page like a person would and photograph it.
//   node test/ui.mjs [chrome|webkit] [390|1280] [outdir]        (needs `npx vite build`)
import { serve } from './serve.mjs'; import fs from 'node:fs'; import path from 'node:path'; import { chromium, webkit } from 'playwright-core';
const [who = 'chrome', width = '1280', out = 'docs/shots'] = process.argv.slice(2), root = new URL('../dist/', import.meta.url).pathname, W = +width, H = W < 800 ? 844 : 900;
const type = { html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp', svg: 'image/svg+xml', ttf: 'font/ttf', woff2: 'font/woff2' }, hits = [];
const srv = await serve(root, (u) => hits.push(u));
const base = `http://127.0.0.1:${srv.address().port}/`, cache = `${process.env.HOME}/Library/Caches/ms-playwright`;
const b = who === 'webkit' ? await webkit.launch() : await chromium.launch({ executablePath: `${cache}/${fs.readdirSync(cache).filter((d) => d.startsWith('chromium_headless')).sort().pop()}/chrome-headless-shell-mac-arm64/chrome-headless-shell` });
fs.mkdirSync(out, { recursive: true }); const until = async (p, f, ms = 40000) => { const t = Date.now(); while (!(await p.evaluate(f))) { if (Date.now() - t > ms) throw new Error('waited too long for ' + f); await p.waitForTimeout(100); } };
const log = [], say = (k, v) => console.log(`${who} ${W}  ${k}: ${v}`), tag = who === 'webkit' ? `_webkit` : '';
try {
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: W < 800 ? 2 : 1, hasTouch: W < 800, isMobile: W < 800 }), p = await ctx.newPage(); p.setDefaultTimeout(30000);
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && log.push(m.text())); p.on('pageerror', (e) => log.push(String(e)));
  const shot = (n, full) => p.screenshot({ path: `${out}/${n}_${W}${tag}.png`, fullPage: !!full });
  await p.goto(base); await until(p, () => [...document.querySelectorAll('.sign img')].every((i) => i.complete)); await p.waitForTimeout(150); await shot('1_arrive');
  await until(p, () => document.documentElement.dataset.ready); await p.waitForTimeout(700); await shot('2_repainting'); await p.waitForTimeout(1600); await shot('3_repainted');
  // is it really the made font? the same word must measure differently in every family, and differently from the fallback
  say('fonts', await p.evaluate(() => { const c = document.createElement('canvas').getContext('2d'), w = (f) => { c.font = `100px ${f}`; return Math.round(c.measureText('Hamburg 25').width); }, n = [...document.fonts].filter((f) => f.family.includes('sign-')); return JSON.stringify({ loaded: n.filter((f) => f.status === 'loaded').length, widths: new Set(n.map((f) => w(`"${f.family.replace(/"/g, '')}", monospace`))).size, fallback: w('monospace') }); }));
  await p.fill('#words', 'Fresh figs & quince jam, 7 days'); await p.waitForTimeout(250); await shot('4_long');
  await p.fill('#words', '本日 コーヒー 50'); await p.waitForTimeout(250); await shot('5_japanese'); say('message', await p.textContent('#missing'));
  say('sideways scroll', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth));
  await p.click('.sign >> nth=4'); await p.waitForTimeout(500); await shot('6_sheet'); await p.keyboard.press('Escape');
  await p.click('a.go'); await p.waitForSelector('.drop'); await p.waitForTimeout(400); await shot('7_photo');
  await p.click('.tries button >> nth=0'); await p.waitForSelector('.corner'); await p.waitForTimeout(2500);
  const Q = JSON.parse(fs.readFileSync(new URL('../src/ui/signs.json', import.meta.url))).find((s) => s.name === 'rooms'), st = await p.locator('.stage').boundingBox(), to = (i) => [st.x + (Q.quad[i][0] / Q.w) * st.width, st.y + (Q.quad[i][1] / Q.h) * st.height];
  const drag = async (i, stop) => { const k = await p.locator('.corner').nth(i).boundingBox(), x = k.x + k.width / 2, y = k.y + k.height / 2, [X, Y] = to(i); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 30, y + 24, { steps: 3 }); await p.mouse.move(X, Y, { steps: 6 }); if (stop) { await p.waitForTimeout(150); await shot('8_corners'); } await p.mouse.up(); };
  for (const i of [0, 1, 3]) await drag(i); await drag(2, true);
  await p.click('.panel .main'); await p.waitForSelector('.found button'); await p.waitForTimeout(200); await shot('9_letters'); say('letters', await p.evaluate(() => [...document.querySelectorAll('.found button')].map((q) => q.getAttribute('aria-label')).join('; ')));
  { // draw one box again
    const r = await p.locator('.stage canvas').boundingBox(), g = await p.evaluate(() => { const v = document.querySelector('.stage svg'), q = v.querySelectorAll('.pick')[1].getBBox(), b = v.viewBox.baseVal; return [q.x / b.width, q.y / b.height, (q.x + q.width) / b.width, (q.y + q.height) / b.height]; });
    await p.mouse.move(r.x + (g[0] - 0.01) * r.width, r.y + (g[1] - 0.02) * r.height); await p.mouse.down(); await p.mouse.move(r.x + (g[2] + 0.008) * r.width, r.y + (g[3] + 0.02) * r.height, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(400); say('boxes sit on the board', await p.evaluate(() => { const a = document.querySelector('.stage canvas').getBoundingClientRect(), b = document.querySelector('.stage svg').getBoundingClientRect(); return Math.abs(a.height - b.height) < 1 && Math.abs(a.top - b.top) < 1; })); say('after redrawing', await p.textContent('.panel p')); }
  await p.click('.panel .main'); await p.waitForSelector('#photo-view .alphabet'); await until(p, () => document.querySelectorAll('#photo-view .files button').length === 2); await p.waitForTimeout(300); await shot('10_font', true);
  for (const e of ['ttf', 'woff2']) { const [d] = await Promise.all([p.waitForEvent('download'), p.click(`#photo-view .files button:has-text(".${e}")`)]); say('file name', d.suggestedFilename()); await d.saveAs(`out/dl/${who}${W}.${e}`); say(e, fs.statSync(`out/dl/${who}${W}.${e}`).size + ' bytes'); }
  { const [d] = await Promise.all([p.waitForEvent('download'), p.click('text=Save the picture as PNG')]); await d.saveAs(`out/dl/${who}${W}.png`); const s = fs.readFileSync(`out/dl/${who}${W}.png`); say('png', `${s.readUInt32BE(16)}x${s.readUInt32BE(20)}, ${s.length} bytes`); }
  const n = hits.length; say('page can reach the network', await p.evaluate(async () => { try { await fetch(location.href + 'index.html'); return true; } catch { return false; } })); say('worker can reach the network', JSON.stringify(await p.evaluate((u) => document.querySelector('#photo-view')._ask('reach', { url: u }), base + 'index.html').then((r) => r.reached))); say('requests that got through', hits.length - n);
  say('own font loaded', await p.evaluate(() => [...document.fonts].filter((f) => /own-/.test(f.family)).map((f) => f.status).join()));
  console.log(log.length ? `console:\n  ${[...new Set(log)].slice(0, 8).join('\n  ')}` : 'console: clean');
} catch (e) { const pg = b.contexts()[0]?.pages()[0]; if (pg) console.log('on screen:', (await pg.innerText('body')).slice(-500)); console.log('FAILED', String(e).slice(0, 500), log.slice(0, 5)); process.exitCode = 1; } finally { await b.close(); srv.close(); }
