// Shulman's Market through the built page: pictures for the opening of the film and the article.   node tools/video/market.mjs [390|1280]
import fs from 'node:fs'; import { chromium } from 'playwright-core'; import { serve } from '../../test/serve.mjs';
const W = +(process.argv[2] || 1280), out = 'out/video9/cap'; fs.mkdirSync(out, { recursive: true });
const srv = await serve('dist'), b = await chromium.launch({ executablePath: `${process.env.HOME}/Library/Caches/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-mac-arm64/chrome-headless-shell` }), p = await (await b.newContext({ viewport: { width: W, height: W < 800 ? 844 : 720 }, deviceScaleFactor: 1.5, acceptDownloads: true })).newPage(); p.setDefaultTimeout(60000); p.on('pageerror', (e) => console.log('ERROR', String(e)));
const shot = (n) => p.screenshot({ path: `${out}/market_${n}_${W}.png`, fullPage: W < 800 }), save = async (label, f) => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(`text="${label}"`)]); await d.saveAs(`${out}/${f}`); };
await p.goto(`http://127.0.0.1:${srv.address().port}/#photo`); await p.waitForSelector('.tries img'); await p.waitForTimeout(500); await shot('0start');
await p.click('.tries button >> nth=2'); await p.waitForSelector('.corner'); await p.waitForTimeout(2500); await shot('1rings');
let t = Date.now(); await p.click('.panel .main'); await p.waitForSelector('.found button'); await p.waitForTimeout(400); await shot('2letters');
console.log(W, `read ${Date.now() - t} ms |`, (await p.evaluate(() => [...document.querySelectorAll('.found button')].map((e) => e.getAttribute('aria-label')))).join('; '), '|', await p.textContent('.panel > .busy'));
while (await p.locator('text=/^Yes, it is/').count()) { await p.click('text=/^Yes, it is/'); await p.waitForTimeout(250); }
t = Date.now(); await p.click('.panel .main'); await p.waitForSelector('#photo-view .alphabet'); console.log(`font ${Date.now() - t} ms`);
for (const [w, f] of [['Fresh eggs', 'eggs'], ['Open 8 to 6', 'open']]) { await p.fill('.panel .says >> nth=0', w); await p.waitForTimeout(500); if (W > 800) await save('Save the picture as PNG', `market_${f}.png`); }
await shot('3font'); if (W > 800) await save('Download .ttf', 'market.ttf'); await b.close(); srv.close(); srv.closeAllConnections();
