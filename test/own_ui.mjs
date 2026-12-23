// A stranger's first minute: photographs nobody tuned for, through the built page.   node test/own_ui.mjs outdir [390|1280] [case ...]
// "auto" leaves the rings where the page put them; "hand" drags them round the words. Needs out/wall/pool (tools/fetch_wall.py).
import fs from 'node:fs'; import sharp from 'sharp'; import { serve } from './serve.mjs'; import { webkit } from 'playwright-core';
const C = {
  crate: ['S003', 'Glass with care', .37, .47, .97, .47, .97, .9, .37, .9], shop: ['S014', 'Fades & Blades', .245, .505, .75, .505, .75, .548, .245, .548], station: ['S027', 'Underground', .5, .37, .795, .465, .795, .55, .5, .455],
  swiss: ['S031', 'schweizerische mobiliar-versicherung', .05, .63, .95, .63, .95, .9, .05, .9], city: ['S033', 'New York', .16, .67, .82, .67, .82, .87, .16, .87],
  sideways: ['S031', 'Mobiliar-Versicherung', .05, .76, .95, .76, .95, .9, .05, .9, 90], upside: ['S033', 'City', .34, .4, .64, .4, .64, .64, .34, .64, 180], hello: ['../../judge6/photos/archers', 'HELLO', 0, 0, 0, 0, 0, 0, 0, 0], factory: ['../../judge6/photos/factory', 'FACTORY OUTLET', 0, 0, 0, 0, 0, 0, 0, 0],
};
const [out, width = '390', ...ask] = process.argv.slice(2), W = +width, runs = ask.length ? ask : Object.keys(C).flatMap((k) => (C[k][2] || C[k][4] ? [`${k}:hand`] : [`${k}:auto`]));
fs.mkdirSync(out, { recursive: true }); const srv = await serve(new URL('../dist/', import.meta.url).pathname), b = await webkit.launch();
const one = async (run) => {
  const [k, how = 'hand'] = run.split(':'), [f, words, ...q0] = C[k], turned = q0[8] || 0, p = await b.newPage({ viewport: { width: W, height: W < 800 ? 844 : 900 }, deviceScaleFactor: 1 }), log = [], say = (s) => log.push(s), shot = (n) => p.screenshot({ path: `${out}/${k}_${how}_${n}_${W}.png`, fullPage: true }); p.setDefaultTimeout(30000); p.on('pageerror', (e) => say('ERROR ' + e));
  try {
    const src = new URL(`../out/wall/pool/${f}.jpg`, import.meta.url).pathname, file = await sharp(src).rotate(turned).jpeg().toBuffer(), spin = ([x, y]) => (turned === 90 ? [1 - y, x] : turned === 180 ? [1 - x, 1 - y] : [x, y]); let q = [0, 2, 4, 6].map((i) => spin([q0[i], q0[i + 1]]));
    if (turned === 90) q = [q[3], q[0], q[1], q[2]]; if (turned === 180) q = [q[2], q[3], q[0], q[1]]; // rings keep their places on the screen, whatever way the words run
    await p.goto(`http://127.0.0.1:${srv.address().port}/#photo`); await p.setInputFiles('#file', { name: 'a.jpg', mimeType: 'image/jpeg', buffer: file }); await p.waitForSelector('.corner'); await p.waitForTimeout(2500); await shot('1start');
    if (how === 'hand') { const st = await p.locator('.stage').boundingBox(); for (const i of [0, 1, 3, 2]) { const c = await p.locator('.corner').nth(i).boundingBox(), g = await p.evaluate((n) => { const x = getComputedStyle(document.querySelectorAll('.corner')[n]); return ['--ox', '--oy'].map((v) => parseFloat(x.getPropertyValue(v)) || 0); }, i); await p.mouse.move(c.x + 30, c.y + 30); await p.mouse.down(); await p.mouse.move(st.x + q[i][0] * st.width + g[0], st.y + q[i][1] * st.height + g[1], { steps: 4 }); /* a ring is held a little outside its corner when the sign is low */ await p.mouse.up(); } }
    await p.fill('.says', words); await shot('2rings'); const t = Date.now(); await p.click('.panel .main'); await p.waitForFunction(() => document.querySelector('.found') || /No letters|went wrong/.test(document.querySelector('.busy')?.textContent)); say(`read ${((Date.now() - t) / 1000).toFixed(1)} s`); await shot('3letters');
    const tiles = await p.evaluate(() => [...document.querySelectorAll('.found button')].map((e) => e.getAttribute('aria-label'))), n = (r) => tiles.filter((x) => r.test(x)).length; say(`${tiles.length} letters, ? ${n(/check/)}, not found ${n(/not found/)}`); say(await p.evaluate(() => [...document.querySelectorAll('.panel .note, .bad:not([hidden]) p, .panel .busy')].map((e) => e.textContent).filter(Boolean).join(' / ')));
    if (await p.isDisabled('.panel .main')) say('font blocked'); else { const t1 = Date.now(); await p.click('.panel .main'); await p.waitForSelector('#photo-view .alphabet'); say(`font ${((Date.now() - t1) / 1000).toFixed(1)} s, named ${await p.inputValue('.says.name')}`); await p.waitForTimeout(300); await shot('4font'); }
  } catch (e) { say('FAILED ' + String(e).slice(0, 200)); await shot('x'); }
  console.log(run.padEnd(14), log.join(' | ')); await p.close();
};
const todo = [...runs]; await Promise.all([0, 1, 2].map(async () => { while (todo.length) await one(todo.shift()); })); await b.close(); srv.close();
