// Real photographs that might go on the wall: read them with the corners in wall_photos.json, build the font, take the
// lettering off. Draws letter boxes | cleaned board | "OPEN LATE" on it.   node test/wall_photos.mjs [id ...] -> out/wall/tried.png
import fs from 'node:fs'; import sharp from 'sharp'; import { load, each } from './util.mjs'; import { read, build, flatBox } from '../src/engine/index.js'; import { strip } from '../src/engine/board.js'; import { pathOf } from '../src/engine/trace.js';
const J = JSON.parse(fs.readFileSync(new URL('./wall_photos.json', import.meta.url))), at = (p) => new URL(`../out/wall/${p}`, import.meta.url).pathname, ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(J);
fs.mkdirSync(at('tried'), { recursive: true });
await each(import.meta.url, ids, [], async (n) => {
  const [text, ...f] = J[n], img = await load(at(`pool/${n}.jpg`), 1920), s = read(img, [0, 2, 4, 6].map((i) => [f[i] * img.width, f[i + 1] * img.height]), text), b = strip(s), font = build(s), { width: w, height: h } = s.flat;
  const raw = (d) => sharp(Buffer.from(d.buffer.slice(0)), { raw: { width: w, height: h, channels: 4 } }), svg = (q) => [{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${q}</svg>`) }];
  const box = s.letters.map((g) => { const [x0, y0, x1, y1] = flatBox(s, g); return `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="none" stroke="#f0f" stroke-width="${w / 200}"/>`; }).join('');
  let x = 0, words = ''; for (const c of 'OPEN LATE') { const g = font.glyph[c]; if (g) words += `<path transform="translate(${x})" d="${pathOf(g.contours)}"/>`; x += g ? g.advance : font.space; }
  const k = Math.min((w * 0.9) / x, (h * 0.8) / 700); words = `<g fill="rgb(${b.ink})" fill-rule="evenodd" transform="translate(${(w - x * k) / 2} ${(h + 700 * k) / 2}) scale(${k})">${words}</g>`;
  const cells = []; for (const p of [raw(s.flat.data).composite(svg(box)), raw(b.clean), raw(b.clean).composite(svg(words))]) cells.push(await sharp(await p.png().toBuffer()).resize({ width: 420, height: 130, fit: 'contain', background: '#fff' }).png().toBuffer());
  await sharp({ create: { width: 1280, height: 136, channels: 3, background: '#fff' } }).composite(cells.map((input, i) => ({ input, left: i * 427, top: 3 }))).png().toFile(at(`tried/${n}.png`));
  console.log(n, text, `boxes ${s.letters.length}/${text.replace(/\s/g, '').length}`, 'cost', s.cost?.toFixed(2), 'fit', font.fit.toFixed(2), 'worn', b.paint ? b.paint.worn.toFixed(3) : '-', `${w}x${h}`);
});
if (!process.env.SF_CHILD) { const ok = ids.filter((n) => fs.existsSync(at(`tried/${n}.png`))); await sharp({ create: { width: 1280, height: 136 * ok.length, channels: 3, background: '#fff' } }).composite(ok.map((n, i) => ({ input: at(`tried/${n}.png`), left: 0, top: 136 * i }))).png().toFile(at('tried.png')); console.log(ok.join(' ')); }
