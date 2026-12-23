import sharp from 'sharp';
import fs from 'node:fs';
export async function load(file, max = 1600) {
  const { data, info } = await sharp(file).rotate().resize({ width: max, height: max, fit: 'inside', withoutEnlargement: true }).removeAlpha().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
}
export const truth = () => JSON.parse(fs.readFileSync(new URL('../samples/truth.json', import.meta.url)));
/** Real photographs on the wall: where the board is, and which line its font is read from. */
export const photos = () => JSON.parse(fs.readFileSync(new URL('../samples/photos.json', import.meta.url)));
const inside = (q, x, y) => { let s = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; s += Math.sign((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])); } return Math.abs(s) === 4; };
export function quadIoU(a, b) { let i = 0, u = 0; const P = [...a, ...b], x0 = Math.min(...P.map((p) => p[0])), x1 = Math.max(...P.map((p) => p[0])), y0 = Math.min(...P.map((p) => p[1])), y1 = Math.max(...P.map((p) => p[1])); const sx = (x1 - x0) / 80, sy = (y1 - y0) / 80; for (let y = y0 + sy / 2; y < y1; y += sy) for (let x = x0 + sx / 2; x < x1; x += sx) { const A = inside(a, x, y), B = inside(b, x, y); i += A && B; u += A || B; } return i / u; }
import v8 from 'node:v8'; import { createHash } from 'node:crypto';
/** Finding letters is the slow half and rarely changes, so keep its result until the reading code or the photo does. */
export async function scanOf(name, text) {
  const { chooseBoard, read } = await import('../src/engine/index.js'), at = (p) => new URL(p, import.meta.url).pathname, h = createHash('sha1').update(text + '3');
  for (const f of ['img', 'quad', 'segment', 'skeleton']) h.update(fs.readFileSync(at(`../src/engine/${f}.js`)));
  const file = at(`../samples/${name}.jpg`); h.update(fs.readFileSync(file));
  const key = at(`../out/cache/${name}-${h.digest('hex').slice(0, 12)}`);
  if (fs.existsSync(key)) return v8.deserialize(fs.readFileSync(key));
  const img = await load(file), b = chooseBoard(img, text), scan = read(img, b.quad, text, b);
  fs.mkdirSync(at('../out/cache'), { recursive: true }); fs.writeFileSync(key, v8.serialize(scan)); return scan;
}

/** The same, with the corners taken from the drawing data: used for the twelve signs on the front page. */
export async function scanFor(name, t) {
  const { read } = await import('../src/engine/index.js'), at = (p) => new URL(p, import.meta.url).pathname, h = createHash('sha1').update(t.text + JSON.stringify(t.quad) + '1');
  for (const f of ['img', 'quad', 'segment', 'skeleton']) h.update(fs.readFileSync(at(`../src/engine/${f}.js`)));
  const file = at(`../samples/${t.file || name}.jpg`); h.update(fs.readFileSync(file));
  const key = at(`../out/cache/q-${name}-${h.digest('hex').slice(0, 12)}`);
  if (fs.existsSync(key)) return v8.deserialize(fs.readFileSync(key));
  const img = await load(file), scan = read(img, t.quad, t.text);
  fs.mkdirSync(at('../out/cache'), { recursive: true }); fs.writeFileSync(key, v8.serialize(scan)); return scan;
}

/** Run `job` for every name, four processes at a time. Names are independent. */
export async function each(url, names, args, job, jobs = 4) {
  if (process.env.SF_CHILD) return job(process.env.SF_CHILD);
  const { execFile } = await import('node:child_process'), { fileURLToPath } = await import('node:url'), todo = [...names];
  await Promise.all(Array.from({ length: jobs }, async () => { while (todo.length) { const n = todo.shift(); await new Promise((ok) => execFile(process.execPath, [fileURLToPath(url), ...args], { env: { ...process.env, SF_CHILD: n }, maxBuffer: 1e8 }, (e, o, r) => { process.stdout.write(o + (e ? `${n}: ${r}` : '')); if (e) process.exitCode = 1; ok(); })); } }));
}
