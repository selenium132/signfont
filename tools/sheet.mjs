// contact sheet: node tools/sheet.mjs dir out.png cols cellWidth
import sharp from 'sharp'; import fs from 'node:fs';
const [dir, out, cols = 3, cw = 520] = process.argv.slice(2), fsn = fs.readdirSync(dir).filter((f) => /\.(png|jpg)$/.test(f)).sort();
const im = await Promise.all(fsn.map(async (f) => { const b = await sharp(`${dir}/${f}`).resize({ width: +cw - 12 }).toBuffer({ resolveWithObject: true }); return b; }));
let y = 0; const comp = []; for (let i = 0; i < im.length; i += +cols) { const row = im.slice(i, i + +cols); row.forEach((b, k) => comp.push({ input: b.data, left: k * +cw + 6, top: y + 6 })); y += Math.max(...row.map((b) => b.info.height)) + 14; }
await sharp({ create: { width: cols * cw, height: y, channels: 3, background: '#fff' } }).composite(comp).png().toFile(out);
