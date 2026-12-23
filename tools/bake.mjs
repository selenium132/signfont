// Make everything the front page shows, from the signs in src/ui/wall.json (drawings: samples/truth.json, real photographs: samples/photos.json): node tools/bake.mjs [name ...]
// For each sign: the photo (cropped), the patch that hides its lettering, its paint, and its font.
import fs from 'node:fs'; import sharp from 'sharp'; import { brotliCompressSync } from 'node:zlib'; import { wrap } from '../src/ui/wrap.js';
import { load, truth, photos, scanFor, each } from '../test/util.mjs'; import { build, toTTF, rebox } from '../src/engine/index.js'; import { strip, patch, paintMap } from '../src/engine/board.js';
import { pathOf } from '../src/engine/trace.js';
const at = (p) => new URL(`../${p}`, import.meta.url).pathname, P = photos(), T = { ...truth(), ...P }, WALL = JSON.parse(fs.readFileSync(at('src/ui/wall.json'))).flat(), ALL = ['shulman', ...WALL], names = process.argv.slice(2).length ? process.argv.slice(2) : ALL; // the first is the large sign at the top of the page
for (const d of ['public/signs', 'out/bake']) fs.mkdirSync(at(d), { recursive: true });
await each(import.meta.url, names, [], async (n) => {
  const t = T[n], file = at(`samples/${t.file || n}.jpg`), img = await load(file), scan = (t.missed || []).reduce((s, box) => rebox(s, s.letters.length, box, '.') || s, await scanFor(n, t)), source = t.from ? await scanFor(n, t.from) : scan, b = strip(scan);
  if (t.whole) b.paint = null; // the paint is not worn: what looks like flakes is noise in the photo
  if (t.from) { b.ink = strip(source).ink; b.paint = null; } // glare over the other lines is not worn paint, so colour comes from the line the font is read from
  if (t.clear) b.area[3] = Math.min(b.area[3], t.clear * b.height); // something below this line has to stay readable: a barcode
  const p = patch(img, t.quad, b);
  // crop: the board with some wall round it, never a sliver
  const X = t.quad.map((q) => q[0]), Y = t.quad.map((q) => q[1]), wide = Math.max(...X) - Math.min(...X), pad = 0.1 * wide;
  let x0 = Math.max(0, Math.min(...X) - pad), x1 = Math.min(img.width, Math.max(...X) + pad), y0 = Math.max(0, Math.min(...Y) - pad), y1 = Math.min(img.height, Math.max(...Y) + pad);
  const need = (x1 - x0) / 1.75 - (y1 - y0); if (need > 0) { y0 -= need / 2; y1 += need / 2; if (y0 < 0) { y1 -= y0; y0 = 0; } if (y1 > img.height) { y0 = Math.max(0, y0 - y1 + img.height); y1 = img.height; } }
  const c = { left: Math.round(x0), top: Math.round(y0), width: Math.round(x1 - x0), height: Math.round(y1 - y0) };
  if (t.crop) [c.left, c.top, c.width, c.height] = t.crop;
  const photo = sharp(file).extract(c);
  await photo.clone().webp({ quality: 82 }).toFile(at(`public/signs/${n}.webp`)); await photo.clone().resize({ width: 560 }).webp({ quality: 80 }).toFile(at(`public/signs/${n}-s.webp`));
  await sharp(Buffer.from(p.data), { raw: { width: p.width, height: p.height, channels: 4 } }).webp({ quality: 82, alphaQuality: 90 }).toFile(at(`public/signs/${n}-bare.webp`));
  await sharp(Buffer.from(paintMap(b)), { raw: { width: b.width, height: b.height, channels: 4 } }).resize({ width: 700 }).webp({ quality: 80, alphaQuality: 80 }).toFile(at(`public/signs/${n}-paint.webp`));
  const f = build(source), ttf = Buffer.from(toTTF(f, `Signfont ${n[0].toUpperCase()}${n.slice(1)}`)); fs.writeFileSync(at(`public/signs/${n}.ttf`), ttf); fs.writeFileSync(at(`public/signs/${n}.woff2`), wrap(new Uint8Array(ttf), (b) => brotliCompressSync(b)));
  const r = (v) => Math.round(v * 10) / 10, how = { sign: '', parts: '', pen: '' }; for (const g of Object.values(f.glyph)) how[g.how] += g.ch;
  fs.writeFileSync(at(`out/bake/${n}.json`), JSON.stringify({ name: n, text: t.label || (t.from ? t.from.text : t.text), ...(t.credit ? { credit: t.credit } : {}), w: c.width, h: c.height, quad: t.quad.map((q) => [r(q[0] - c.left), r(q[1] - c.top)]), bare: [p.x - c.left, p.y - c.top, p.width, p.height], board: [b.width, b.height], area: b.area, tall: capOf(f, b, scan) * (t.grow || 1), ink: b.ink, glow: b.glow, how, glyphs: Object.fromEntries(Object.values(f.glyph).map((g) => [g.ch, [g.advance, pathOf(g.contours)]])) }));
  console.log(n, 'worn', b.paint ? b.paint.worn.toFixed(3) : '-', 'crop', c.width, c.height);
});
function capOf(f, b, scan) { const l = scan.letters.filter((g) => /[A-Z0-9bdfhkl]/.test(g.ch)).map((g) => g.m.h).sort((x, y) => x - y); return l.length ? l[l.length >> 1] : b.tall; }
if (!process.env.SF_CHILD) {
  const all = ALL.map((n) => JSON.parse(fs.readFileSync(at(`out/bake/${n}.json`)))), glyphs = {};
  for (const s of all) { fs.writeFileSync(at(`src/ui/signs/${s.name}.json`), JSON.stringify(s.glyphs)); delete s.glyphs; }
  fs.writeFileSync(at('src/ui/signs.css'), `/* the fonts made from the signs on the wall (written by tools/bake.mjs) */\n${ALL.map((n) => `@font-face { font-family: "sign-${n}"; src: url("/signs/${n}.woff2") format("woff2"), url("/signs/${n}.ttf") format("truetype"); font-display: block; }`).join('\n')}\n`);
  fs.writeFileSync(at('src/ui/signs.json'), JSON.stringify(all, null, 0).replace(/\},\{"name/g, '},\n{"name'));
}
