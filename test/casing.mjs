// The words typed in the wrong case: how many letters still come out, and as the right character?   node test/casing.mjs [name ...]
import fs from 'node:fs'; import { load, truth, photos, each } from './util.mjs'; import { read } from '../src/engine/index.js';
const T = truth(), P = photos(), S = JSON.parse(fs.readFileSync(new URL('../src/ui/signs.json', import.meta.url))), all = [...Object.keys(T).filter((n) => n !== '1927' && n !== 'coffee'), 'private', 'skiing', 'fishing', 'podner'], names = process.argv.slice(2).length ? process.argv.slice(2) : all;
await each(import.meta.url, names, [], async (n) => {
  const real = P[n], img = await load(new URL(real ? `../public/signs/${n}.webp` : `../samples/${n}.jpg`, import.meta.url).pathname), q = real ? S.find((s) => s.name === n).quad : T[n].quad, text = (real || T[n]).text, plain = text.replace(/\s/g, ''), r = [], t0 = performance.now();
  for (const [k, t] of [['as painted', text], ['lower', text.toLowerCase()], ['Title', text.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase())], ['UPPER', text.toUpperCase()]]) { const s = read(img, q, t); r.push(`${k} ${s.letters.filter((g) => g.ch === plain[g.at]).length}/${plain.length} ${s.cost.toFixed(2)}`); }
  console.log(n.padEnd(8), r.join(' | '), ((performance.now() - t0) / 4000).toFixed(1), 's');
});
