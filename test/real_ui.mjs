// Real photographs through the real page, corners set by dragging. Needs out/real/pool (tools/fetch_free.py).
//   node test/real_ui.mjs outdir 05 09 ...
import fs from 'node:fs'; import path from 'node:path'; import { serve } from './serve.mjs'; import { chromium } from 'playwright-core';
const src = fs.readFileSync(new URL('./real.mjs', import.meta.url), 'utf8'), J = Function(`return ${src.match(/const J = (\{.*?\]\s*\});/s)[1]}`)();
const [out, ...ns] = process.argv.slice(2), root = new URL('../dist/', import.meta.url).pathname, cache = `${process.env.HOME}/Library/Caches/ms-playwright`; fs.mkdirSync(out, { recursive: true });
const srv = await serve(root);
const b = await chromium.launch({ executablePath: `${cache}/${fs.readdirSync(cache).filter((d) => d.startsWith('chromium_headless')).sort().pop()}/chrome-headless-shell-mac-arm64/chrome-headless-shell` });
await Promise.all(ns.map(async (n) => {
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } }), [text, ...f] = J[n]; p.setDefaultTimeout(40000);
  try {
    await p.goto(`http://127.0.0.1:${srv.address().port}/#photo`); await p.setInputFiles('#file', new URL(`../out/real/pool/${n}.jpg`, import.meta.url).pathname); await p.waitForSelector('.corner'); await p.waitForTimeout(3000); await p.screenshot({ path: `${out}/${n}_1start.png` });
    const st = await p.locator('.stage').boundingBox();
    for (const i of [0, 1, 3, 2]) { const k = await p.locator('.corner').nth(i).boundingBox(); await p.mouse.move(k.x + 30, k.y + 30); await p.mouse.down(); await p.mouse.move(st.x + f[2 * i] * st.width, st.y + f[2 * i + 1] * st.height, { steps: 4 }); await p.mouse.up(); }
    await p.fill('.says', text); const t = Date.now(); await p.click('.panel .main'); await p.waitForSelector('.found'); const t1 = Date.now(); await p.screenshot({ path: `${out}/${n}_2letters.png` }); await p.click('.panel .main'); await p.waitForSelector('#photo-view .alphabet'); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/${n}_3font.png` }); console.log(n, text, 'read', t1 - t, 'ms, build', Date.now() - t1 - 400, 'ms');
  } catch (e) { console.log(n, text, 'FAILED', String(e).slice(0, 160), (await p.innerText('.panel').catch(() => '')).slice(-200)); await p.screenshot({ path: `${out}/${n}_failed.png` }); }
  await p.close();
})); await b.close(); srv.close();
