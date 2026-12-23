// Does the tool know when it has the wrong letters?   node test/doubt.mjs [id ...]
// Right words: how many good boxes get a "?" for nothing. Wrong words (HELLO, OPEN LATE): is at least one thing questioned?
// Needs the photographs in out/wall/pool and out/real/pool (tools/fetch_wall.py, tools/fetch_free.py).
import fs from 'node:fs'; import v8 from 'node:v8'; import { load, each } from './util.mjs'; import { createHash } from 'node:crypto'; import { readFrame, tend } from '../src/engine/index.js'; import { lacks } from '../src/engine/regain.js'; import { check } from '../src/engine/check.js';
const at = (p) => new URL(p, import.meta.url), A = JSON.parse(fs.readFileSync(at('./wall_photos.json'))), B = Function(`return ${fs.readFileSync(at('./real.mjs'), 'utf8').match(/const J = (\{.*?\]\s*\});/s)[1]}`)();
const J = { ...A, ...Object.fromEntries(Object.entries(B).map(([k, v]) => ['r' + k, v])) }; for (const k of ['C018all', 'F018', 'A028']) delete J[k];
const good = 'A037 A039 A025 A018 C018 C020 C012 C005 E000 A010 A038 F014 E009 F013 F016 D001 r14 r15 r16 r03 r07 r05 r04 r06'.split(' '); // boxes checked by eye
const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(J), out = at('../out/doubt/').pathname; fs.mkdirSync(out, { recursive: true });
const src = (f) => fs.readFileSync(at(`../src/engine/${f}.js`), 'utf8'), whole = src('index'), slow = whole.slice(whole.indexOf('export function read('), whole.indexOf('/** A found letter')); // reading is the slow part: keep it until the reading code changes
const ver = createHash('sha1').update(['img', 'quad', 'segment', 'skeleton', 'pen', 'check'].map(src).join() + slow).digest('hex');
await each(import.meta.url, ids, [], async (n) => {
  const [text, ...f] = J[n], res = {}; let img;
  for (const t of [text, 'HELLO', 'OPEN LATE']) {
    const key = `${out}${n}-${t.replace(/\W/g, '').slice(0, 9)}.bin`; let s, old = fs.existsSync(key) && v8.deserialize(fs.readFileSync(key));
    if (old && old.ver === ver) s = old.s; else { img ||= await load(at(n[0] === 'r' ? `../out/real/pool/${n.slice(1)}.jpg` : `../out/wall/pool/${n}.jpg`).pathname, 1600); s = readFrame(img, [0, 2, 4, 6].map((i) => [f[i] * img.width, f[i + 1] * img.height]), t); delete s.lay.lab; delete s.lay.rows; delete s.lay.memo; fs.writeFileSync(key, v8.serialize({ ver, s })); }
    s = tend(s); if (process.env.SHOW && t === text) console.log(n, 'lacks', s.letters.map((g) => [g.ch, lacks(g)]).filter((q) => q[1] > 0.3).map((q) => q[0] + q[1].toFixed(1)).join(' '), '| lost', s.letters.filter((g) => g.lost > 0.03).map((g) => g.ch + g.lost.toFixed(2)).join(' '), '| back', s.letters.filter((g) => g.regained).map((g) => g.ch + g.regained.toFixed(2)).join(' '), '| shed', s.letters.filter((g) => g.shed).map((g) => g.ch).join(''));
    res[t] = { n: s.letters.length, gone: s.missing, odd: [...check(s)].map((i) => s.letters[i].ch).join('') };
  }
  fs.writeFileSync(`${out}${n}.json`, JSON.stringify(res));
});
if (!process.env.SF_CHILD) {
  let letters = 0, flagged = 0, boards = 0, clean = 0, wrong = 0, odd = 0, silent = 0;
  for (const n of ids) {
    const r = Object.entries(JSON.parse(fs.readFileSync(`${out}${n}.json`))), a = r[0][1]; console.log(n, r.map(([t, q]) => `[${t.slice(0, 12)}] ${q.n} found, ? ${q.odd || '-'}${q.gone ? `, ${q.gone} not found` : ''}`).join(' | '));
    if (good.includes(n)) { boards++; letters += a.n; flagged += a.odd.length; clean += !a.odd; }
    for (const [, q] of r.slice(1)) { wrong++; odd += !!q.odd; silent += !q.odd && !q.gone; }
  }
  console.log(`right words: ${flagged} of ${letters} good boxes get a "?" (${clean} of ${boards} signs have none). wrong words: ${odd} of ${wrong} get a "?", ${silent} pass with nothing said`);
}
