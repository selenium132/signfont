// Two of the pictures offered under "Try one of these", through the page to a saved PNG.   node test/try_photo.mjs outdir   (WebKit)
import fs from 'node:fs'; import { serve } from './serve.mjs'; import { webkit } from 'playwright-core';
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true }); const srv = await serve(new URL('../dist/', import.meta.url).pathname), b = await webkit.launch(), S = JSON.parse(fs.readFileSync(new URL('../src/ui/signs.json', import.meta.url)));
for (const [nth, n, words] of [[1, 'fishing', 'Picnic by the lake'], [2, 'market', 'Open 8 to 6']]) {
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } }), q = S.find((s) => s.name === n); p.setDefaultTimeout(60000);
  await p.goto(`http://127.0.0.1:${srv.address().port}/#photo`); await p.click(`.tries button >> nth=${nth}`); await p.waitForSelector('.corner'); await p.waitForTimeout(2500); const st = await p.locator('.stage').boundingBox();
  if (q) for (const i of [0, 1, 3, 2]) { // the market sample comes with its corners set
    const k = await p.locator('.corner').nth(i).boundingBox(), x = k.x + k.width / 2, y = k.y + k.height / 2; await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(st.x + (q.quad[i][0] / q.w) * st.width, st.y + (q.quad[i][1] / q.h) * st.height, { steps: 5 }); await p.mouse.up(); }
  await p.screenshot({ path: `${out}/${n}_corners.png` }); if (process.env.LOOK) { console.log(n, await p.innerText('.panel')); await p.close(); continue; }
  await p.click('.panel .main'); await p.waitForSelector('.found button'); console.log(n, await p.evaluate(() => [...document.querySelectorAll('.found button')].filter((e) => /not found/.test(e.ariaLabel || e.getAttribute('aria-label'))).length), 'letters not found');
  for (let k; (k = await p.locator('.found .odd').count());) { const yes = p.locator('.ask button').first(); console.log(n, 'answered:', await yes.innerText()); await yes.click(); await p.waitForFunction((k) => document.querySelectorAll('.found .odd').length < k, k); }
  await p.click('.panel .main'); await p.waitForSelector('#photo-view .alphabet'); await p.fill('#photo-view .says', words); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/${n}_screen.png` });
  const [d] = await Promise.all([p.waitForEvent('download'), p.click('text=Save the picture as PNG')]); await d.saveAs(`${out}/${n}_saved.png`); await p.close();
}
await b.close(); srv.close();
