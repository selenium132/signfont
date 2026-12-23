// Photographs through the real page, rings dragged by hand, at a phone's width or a desk's.
//   node test/walk.mjs list.json outdir 390 [id ...]     (list.json as in test/look.mjs; DIST=folder of the built page)
import fs from 'node:fs'; import path from 'node:path'; import { serve } from './serve.mjs'; import { chromium } from 'playwright-core';
const [list, out, width, ...some] = process.argv.slice(2), W = +width, J = JSON.parse(fs.readFileSync(list)), cache = `${process.env.HOME}/Library/Caches/ms-playwright`; fs.mkdirSync(out, { recursive: true });
const srv = await serve(process.env.DIST || new URL('../dist/', import.meta.url).pathname), b = await chromium.launch({ executablePath: `${cache}/${fs.readdirSync(cache).filter((d) => d.startsWith('chromium_headless')).sort().pop()}/chrome-headless-shell-mac-arm64/chrome-headless-shell` });
let bad = 0;
for (const n of some.length ? some : Object.keys(J)) {
  const { file, text, quad: q, say } = J[n], c = await b.newContext({ viewport: { width: W, height: W < 800 ? 844 : 900 }, deviceScaleFactor: W < 800 ? 2 : 1, hasTouch: W < 800 }), p = await c.newPage(), shot = (k) => p.screenshot({ path: `${out}/${n}_${W}_${k}.png`, fullPage: true }); p.setDefaultTimeout(60000); p.on('pageerror', (e) => { bad++; console.log('PAGE ERROR', String(e)); });
  try {
    await p.goto(`http://127.0.0.1:${srv.address().port}/#photo`); await p.setInputFiles('#file', path.resolve(path.dirname(list), file)); await p.waitForSelector('.corner'); await p.waitForTimeout(3000); const st = await p.locator('.stage').boundingBox();
    for (const i of [0, 1, 2, 3]) { const k = p.locator('.corner').nth(i), r = await k.boundingBox(), at = await k.evaluate((e) => [parseFloat(e.style.left), parseFloat(e.style.top)]), x = r.x + 30, y = r.y + 30; if (process.env.SHOW) console.log(i, r, at, st); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + ((q[2 * i] - at[0]) / 100) * st.width, y + ((q[2 * i + 1] - at[1]) / 100) * st.height, { steps: 4 }); await p.mouse.up(); }
    const rings = await p.$$eval('.corner', (l) => l.map((e) => { const r = e.getBoundingClientRect(); return [r.x + 30, r.y + 30]; })), gap = Math.min(...rings.flatMap((a, i) => rings.slice(i + 1).map((d) => Math.hypot(a[0] - d[0], a[1] - d[1]))));
    await shot(1); await p.fill('.says', text); await p.click('.panel .main'); await p.waitForFunction(() => document.querySelector('.found') || /No letters|wrong/.test(document.querySelector('.busy')?.textContent || '')); await shot(2);
    const asked = await p.$$eval('.found button', (l) => l.map((e) => e.getAttribute('aria-label')).filter((a) => !/, found$/.test(a))); let answers = 0;
    while (await p.locator('.panel .main').isDisabled() && answers < 40) { const yes = p.locator('.ask button:has-text("Yes")'), any = p.locator('.ask button').last(); await ((await yes.count()) && !process.env.LEAVE ? yes : any).click(); answers++; await p.waitForTimeout(400); }
    await p.click('.panel .main'); await p.waitForSelector('#photo-view .alphabet'); await p.locator('#photo-view .says').first().fill(say); await p.waitForTimeout(500); await shot(3);
    console.log(W, n, 'rings apart', gap.toFixed(0), 'px; asked:', asked.join(' | ') || 'nothing', '; note:', (await p.locator('.note').first().innerText()).slice(0, 40), gap < 26 ? 'RINGS OVERLAP' : 'ok'); bad += gap < 26;
  } catch (e) { bad++; console.log(W, n, 'STOPPED', String(e).slice(0, 200)); await shot('stop'); }
  await c.close();
}
await b.close(); srv.close(); process.exit(bad ? 1 : 0);
