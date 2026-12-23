// What is taken off the board besides the letters?   node test/strays.mjs outdir [sign[-LETTERS] ...]
// Top: the board, with loose paint in magenta. Bottom: the board cleaned. "hobo3-UE" leaves U and E out, as a person can.
import fs from 'node:fs'; import sharp from 'sharp'; import { load, each } from './util.mjs'; import { readSign, widen } from '../src/engine/index.js'; import { strip, strays } from '../src/engine/board.js';
const at = (p) => new URL(p, import.meta.url), [dir, ...a] = process.argv.slice(2), T = JSON.parse(fs.readFileSync(at('./frame_truth.json'))); fs.mkdirSync(dir, { recursive: true });
const file = (n) => ({ hobo: 'judge8/photos/hobo', antiques: 'judge8/photos/antiques', boot: 'judge8/photos/boot' })[n.replace(/\d$/, '')] || (n[0] === 'r' ? `real/pool/${n.slice(1)}` : `wall/pool/${n}`);
await each(import.meta.url, a.length ? a : ['antiques', 'hobo3-UE', 'hobo1-O', 'boot', 'boot-M', 'C018', 'A018', 'F013', 'A038', 'D001', 'r04', 'C012'], [dir], async (id) => {
  const [n, out = ''] = id.split('-'), img = await load(at(`../out/${file(n)}.jpg`).pathname), s = readSign(img, widen(T[n].tight, 0.12), T[n].text);
  s.left = s.letters.filter((g) => out.includes(g.ch)).map((g) => g.at); s.letters = s.letters.filter((g) => !out.includes(g.ch));
  const { width: w, height: h, data } = s.flat, { extra } = strays(s), t0 = performance.now(), b = strip(s), ms = performance.now() - t0, top = Buffer.from(data); let k = 0;
  for (let i = 0; i < w * h; i++) if (extra[i]) { k++; top[i * 4] = 255; top[i * 4 + 1] = 0; top[i * 4 + 2] = 255; }
  const raw = { width: w, height: h, channels: 4 }, png = (d) => sharp(d, { raw }).png().toBuffer();
  await sharp({ create: { width: w, height: 2 * h + 6, channels: 3, background: '#fff' } }).composite([{ input: await png(top), top: 0, left: 0 }, { input: await png(Buffer.from(b.clean)), top: h + 6, left: 0 }]).png().toFile(`${dir}/${id}.png`);
  console.log(id.padEnd(10), `${k} px of loose paint, ${ms.toFixed(0)} ms`);
});
