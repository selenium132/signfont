// Puts the sample pages on a deployed shelf the way a shop would: photo, rings, words, font, page. Then the checker lists them.
//   node tools/seed_shelf.mjs https://… look               reads each sign and saves pictures of what was found; sends nothing
//   SIGNFONT_LOGIN=<file> node tools/seed_shelf.mjs https://… put   the file has two lines: login<tab>email, password<tab>…
// The photographs are the free ones in samples/ (LICENSES.md). The account must be the checker's (docs/DEPLOY.md, step 11).
import fs from 'node:fs'; import sharp from 'sharp'; import { chromium } from 'playwright-core';
const [site, mode = 'look', only] = process.argv.slice(2), base = site.replace(/\/?$/, '/'), O = 'out/seed', P = JSON.parse(fs.readFileSync('samples/photos.json')), cache = `${process.env.HOME}/Library/Caches/ms-playwright`; fs.mkdirSync(O, { recursive: true });
// The names say Sample, and the second line says whose photograph it is, so that no page looks like a shop's own.
const PAGES = [
  ['podner', 'Howdy, folks', 'Sample: a warning to diggers near Hovenweep', 'Photo: Boyd Norton, U.S. EPA, 1972'],
  ['fishing', 'Boats for hire', 'Sample: a sign by a boat ramp', 'Photo: MarkBuckawicki, 2017, CC0'],
  ['skiing', 'Swim at noon', 'Sample: a board at Detroit Lake', 'Photo: David Falconer, U.S. EPA, 1973'],
  ['payer', 'Closed Sundays', 'Sample: an enamel sign in a beer museum', 'Photo: AlfvanBeem, 2012, CC0'],
  ['market', 'Fresh eggs', 'Sample: Shulman’s Market, Washington, D.C.', 'Photo: Louise Rosskam, 1941 or 1942'],
];
const b = await chromium.launch({ executablePath: `${cache}/${fs.readdirSync(cache).filter((d) => d.startsWith('chromium_headless')).sort().pop()}/chrome-headless-shell-mac-arm64/chrome-headless-shell` }), p = await b.newPage({ viewport: { width: 1280, height: 900 } }); p.setDefaultTimeout(40000);
let signedIn = false;
try { for (const [name, words, shop, town] of PAGES) {
  if (only && !only.split(',').includes(name)) continue;
  await p.goto('about:blank'); await p.goto(`${base}#photo`); await p.waitForSelector('.tries button'); await p.waitForTimeout(500);
  if (name === 'market') { await p.click('.tries button >> nth=2'); await p.waitForSelector('.corner'); await p.waitForTimeout(1500); }
  else {
    const s = P[name].from || P[name], { width: w, height: h } = await sharp(`samples/${name}.jpg`).metadata();
    await p.setInputFiles('#file', `samples/${name}.jpg`); await p.waitForSelector('.corner'); await p.waitForTimeout(2500);
    const st = await p.locator('.stage').boundingBox(); for (const i of [0, 1, 3, 2]) { const k = await p.locator('.corner').nth(i).boundingBox(), at = await p.evaluate((i) => { const c = document.querySelectorAll('.corner')[i].style; return [parseFloat(c.left) / 100, parseFloat(c.top) / 100]; }, i), x = k.x + k.width / 2, y = k.y + k.height / 2; await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + (s.quad[i][0] / w - at[0]) * st.width, y + (s.quad[i][1] / h - at[1]) * st.height, { steps: 8 }); await p.mouse.up(); }
    await p.fill('.says', s.text);
  }
  await p.click('.panel .main'); await p.waitForSelector('.found button'); await p.waitForTimeout(500); const odd = await p.locator('.found .odd').count(); console.log(name, await p.locator('.found button').count(), 'letters,', odd, 'questioned'); await p.screenshot({ path: `${O}/${name}_found.png`, fullPage: true });
  for (let n = 0; n < odd; n++) { await p.locator('.found .odd').first().click(); await p.waitForTimeout(300); await p.screenshot({ path: `${O}/${name}_ask${n}.png` }); await p.locator('.ask button').first().click(); await p.waitForTimeout(300); }
  await p.click('text=Make the font'); await p.waitForSelector('text=Give this lettering its own page', { timeout: 60000 }); await p.fill('.says', words); await p.waitForTimeout(600); await p.screenshot({ path: `${O}/${name}_font.png`, fullPage: true });
  if (mode !== 'put') continue;
  await p.click('text=Give this lettering its own page'); await p.waitForURL(/shelf\.html/); if (!signedIn) { const L = Object.fromEntries(fs.readFileSync(process.env.SIGNFONT_LOGIN, 'utf8').trim().split('\n').map((l) => l.split('\t'))); await p.waitForSelector('input[type=email]'); await p.click('text=I have an account'); await p.fill('input[type=email]', L.login); await p.fill('input[type=password]', L.password); await p.click('.fields .main'); signedIn = true; }
  await p.waitForSelector('text=See the page'); await p.fill('input[autocomplete=organization]', shop); await p.fill('input[autocomplete=address-level2]', town); await p.check('.with-picture input'); await p.click('text=See the page'); await p.waitForURL(/#\/s\//); await p.waitForSelector('text=Only you can see this page'); await p.check('.tick input'); await p.click('text=Make the link work'); await p.waitForFunction(() => /Send this link|needs to look/.test(document.querySelector('.state')?.textContent)); console.log(name, 'is up');
}
if (mode === 'put') { await p.goto(`${base}shelf.html#/check`); await p.waitForSelector('text=Put on the shelf'); for (const [name, , shop] of PAGES) { const c = p.locator('.check', { hasText: shop }); if (!(await c.count())) continue; await c.first().locator('text=Put on the shelf').click(); await c.first().waitFor({ state: 'detached' }).catch(() => {}); console.log(name, 'is on the shelf'); } }
} catch (e) { console.log('STOPPED', String(e).split('\n')[0].slice(0, 300)); await p.screenshot({ path: `${O}/stopped.png` }).catch(() => {}); await b.close(); process.exit(1); }
await b.close();
