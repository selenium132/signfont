// Signs that lie on their side or stand on their head: is the way up found?   node test/turned.mjs [name ...]
// Every sign is given all four ways round. One wrong answer costs a person a whole reading, so upright ones count too.
import fs from 'node:fs'; import { load, truth, photos, each } from './util.mjs'; import { facing } from '../src/engine/index.js';
const T = truth(), P = photos(), S = JSON.parse(fs.readFileSync(new URL('../src/ui/signs.json', import.meta.url))), all = [...Object.keys(T), ...Object.keys(P)], names = process.argv.slice(2).length ? process.argv.slice(2) : all;
await each(import.meta.url, names, [], async (n) => {
  const real = P[n], s = S.find((q) => q.name === n), img = await load(new URL(real ? `../public/signs/${n}.webp` : `../samples/${n}.jpg`, import.meta.url).pathname), q = real ? s.quad : T[n].quad, text = (real || T[n]).text, r = [];
  const t0 = performance.now(); for (const k of [0, 1, 2, 3]) { const f = facing(img, [0, 1, 2, 3].map((i) => q[(i + k) % 4]), text); r.push(`${(f.turns + k) % 4 === 0 ? 'ok   ' : 'WRONG'} ${f.costs?.map((c) => c.toFixed(2)).join(' ') ?? 'skipped'}`); }
  console.log(n.padEnd(8), r.join(' | '), ((performance.now() - t0) / 4000).toFixed(1), 's');
});
