// Draw every font as a sheet, big enough to judge: node test/glyphs.mjs out/dir [name ...]
import fs from 'node:fs'; import sharp from 'sharp'; import { scanOf, truth } from './util.mjs'; import { build } from '../src/engine/index.js'; import { pathOf } from '../src/engine/trace.js';
const [dir, ...a] = process.argv.slice(2), T = truth(); fs.mkdirSync(dir, { recursive: true }); const C = { sign: '#111', parts: '#0b57d0', pen: '#c5221f' };
await Promise.all((a.length ? a : Object.keys(T)).map(async (n) => {
  const f = build(await scanOf(n, T[n].text)); let y = 760, body = '', W = 0;
  for (const l of ['ABCDEFGHIJKLM', 'NOPQRSTUVWXYZ', '0123456789&?!', ...(f.wantLower ? ['abcdefghijklm', 'nopqrstuvwxyz'] : [])]) { let x = 40; for (const ch of l) { const q = f.glyph[ch]; if (!q) { x += 200; continue; } body += `<path fill="${C[q.how]}" d="${pathOf(q.contours, 1, -1, x, y)}"/>`; x += q.advance + 40; } W = Math.max(W, x); y += 960; }
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${y - 700}" width="1000"><rect width="100%" height="100%" fill="#fff"/>${body}</svg>`)).png().toFile(`${dir}/${n}.png`);
}));
