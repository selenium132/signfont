// Look at the boards with their lettering taken off: node test/strip.mjs out/dir [name ...]
import fs from 'node:fs'; import sharp from 'sharp'; import { truth, scanFor, each } from './util.mjs'; import { strip } from '../src/engine/board.js';
const [dir, ...a] = process.argv.slice(2), T = truth(); fs.mkdirSync(dir, { recursive: true });
await each(import.meta.url, a.length ? a : Object.keys(T), [dir], async (n) => {
  const s = await scanFor(n, T[n]), t = performance.now(), b = strip(s), ms = Math.round(performance.now() - t), raw = { width: b.width, height: b.height, channels: 4 };
  const [l, t0, r, bt] = b.area, svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${b.width}" height="${b.height}"><path d="M${l} ${t0}H${r}V${bt}H${l}Z" fill="none" stroke="#0f0" stroke-width="2"/></svg>`;
  const A = await sharp(Buffer.from(s.flat.data), { raw }).png().toBuffer(), B = await sharp(Buffer.from(b.clean), { raw }).composite([{ input: Buffer.from(svg) }]).png().toBuffer();
  await sharp({ create: { width: b.width, height: b.height * 2, channels: 3, background: '#fff' } }).composite([{ input: A, top: 0, left: 0 }, { input: B, top: b.height, left: 0 }]).png().toFile(`${dir}/${n}.png`);
  console.log(n, b.width, b.height, 'letters', s.letters.length, 'ink', b.ink, 'neon', b.neon, 'wear', b.wear.toFixed(3), 'area', b.area, 'box', b.box, ms + 'ms');
});
