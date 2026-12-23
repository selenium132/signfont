// People do not set corners to the pixel. Read each wall photograph eight times with every corner moved up to 0.6% of the
// picture's width, and count the letters still found.   node test/jitter.mjs [name ...]
import fs from 'node:fs'; import { load, photos, each } from './util.mjs'; import { readSign } from '../src/engine/index.js';
const P = photos(), S = JSON.parse(fs.readFileSync(new URL('../src/ui/signs.json', import.meta.url))), names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(P);
await each(import.meta.url, names, [], async (n) => {
  const s = S.find((q) => q.name === n), img = await load(new URL(`../public/signs/${n}.webp`, import.meta.url).pathname), want = P[n].text.replace(/\s/g, '').length, r = [], t0 = performance.now();
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  for (let k = 0; k < 8; k++) r.push(readSign(img, s.quad.map(([x, y]) => [x + rnd() * 0.012 * s.w, y + rnd() * 0.012 * s.w]), P[n].text).letters.length);
  console.log(n.padEnd(8), `of ${want}:`, r.join(' '), `  ${((performance.now() - t0) / 8000).toFixed(1)} s each`);
});
