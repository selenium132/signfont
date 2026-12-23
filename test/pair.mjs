// The sign as photographed, next to the same sign repainted, large.   node test/pair.mjs out.png "words" [name ...]   (after vite build; DIST=dir to compare another build)
import fs from 'node:fs'; import path from 'node:path'; import { serve } from './serve.mjs'; import { chromium } from 'playwright-core'; import sharp from 'sharp';
const [out, words, ...ns] = process.argv.slice(2), root = new URL(`../${process.env.DIST || 'dist'}/`, import.meta.url).pathname, cache = `${process.env.HOME}/Library/Caches/ms-playwright`;
const srv = await serve(root);
const b = await chromium.launch({ executablePath: `${cache}/${fs.readdirSync(cache).filter((d) => d.startsWith('chromium_headless')).sort().pop()}/chrome-headless-shell-mac-arm64/chrome-headless-shell` });
const p = await b.newPage({ viewport: { width: 1280, height: 1000 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.waitForSelector('html[data-ready]'); await p.fill('#words', words); await p.waitForTimeout(500);
const rows = [], W = 640; let y = 0;
for (const n of ns) { const e = p.locator(`.sign:has(img[src*="/${n}.webp"])`), a = await e.screenshot(); await p.click('#before'); const o = await e.screenshot(); await p.click('#before'); let h = 0; for (const [i, q] of [o, a].entries()) { const r = await sharp(q).resize({ width: W }).png().toBuffer({ resolveWithObject: true }); h = r.info.height; rows.push({ input: r.data, left: i * W, top: y }); } y += h; }
await sharp({ create: { width: 2 * W, height: y, channels: 3, background: '#fff' } }).composite(rows).png().toFile(out); await b.close(); srv.close();
