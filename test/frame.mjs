// How closely can the rings be drawn?   node test/frame.mjs [--truth] [--plain] [--quick] [sign ...]
// The tightest frame is the box round the letters themselves. It is then grown and shrunk by up to 2% of its own width on
// every side, and each reading is compared, box by box, with one checked by eye (test/frame_truth.json).
// --plain reads the frame exactly as drawn, the way it was done before. --quick tries three sizes instead of seven. Photographs: see "The photographs" in the README.
import fs from 'node:fs'; import { load, each } from './util.mjs'; import { read, readSign, boxOf, flatBox } from '../src/engine/index.js'; import { check } from '../src/engine/check.js'; import { project } from '../src/engine/quad.js';
const at = (p) => new URL(p, import.meta.url), args = process.argv.slice(2), plain = args.includes('--plain'), truth = at('./frame_truth.json'), out = at('../out/frame/').pathname; fs.mkdirSync(out, { recursive: true });
const wall = JSON.parse(fs.readFileSync(at('./wall_photos.json'))), real = Function(`return ${fs.readFileSync(at('./real.mjs'), 'utf8').match(/const J = (\{.*?\]\s*\});/s)[1]}`)();
const J = { // [file, words, a loose frame]
  hobo1: ['judge8/photos/hobo', "HOBO JOE'S", .277, .288, .598, .294, .595, .37, .277, .366], hobo2: ['judge8/photos/hobo', 'BAR-B-Q', .3, .377, .565, .38, .565, .445, .3, .44], hobo3: ['judge8/photos/hobo', 'ANTIQUES', .305, .454, .582, .459, .578, .536, .305, .529],
  antiques: ['judge8/photos/antiques', 'ANTIQUES', .305, .158, .655, .158, .655, .237, .305, .237], boot: ['judge8/photos/boot', 'CUSTOM BOOTMAKER', .478, .655, .865, .632, .865, .69, .478, .707],
};
for (const k of 'A037 A039 A025 A018 C018 C020 C012 C005 E000 A010 A038 F014 E009 F013 F016 D001'.split(' ')) J[k] = [`wall/pool/${k}`, ...wall[k]];
for (const k of '14 15 16 03 07 05 04 06'.split(' ')) J[`r${k}`] = [`real/pool/${k}`, ...real[k]];
const named = args.filter((a) => a[0] !== '-'), ids = named.length ? named : Object.keys(J), STEPS = args.includes('--quick') ? [-1, 0, 1] : [-2, -1, -0.5, 0, 0.5, 1, 2];
const box4 = (s, g) => boxOf(s, g).flat().map((v) => +v.toFixed(1)), hull = (b) => [Math.min(b[0], b[2], b[4], b[6]), Math.min(b[1], b[3], b[5], b[7]), Math.max(b[0], b[2], b[4], b[6]), Math.max(b[1], b[3], b[5], b[7])];
const same = (a, b) => { const p = hull(a), q = hull(b), i = Math.max(0, Math.min(p[2], q[2]) - Math.max(p[0], q[0])) * Math.max(0, Math.min(p[3], q[3]) - Math.max(p[1], q[1])), ar = (r) => (r[2] - r[0]) * (r[3] - r[1]); return i / (ar(p) + ar(q) - i); };
const mode = args.includes('--truth') ? 'truth' : plain ? 'plain' : 'now', T = fs.existsSync(truth) ? JSON.parse(fs.readFileSync(truth)) : {};
await each(import.meta.url, ids, args, async (n) => {
  const [f, text, ...c] = J[n], img = await load(at(`../out/${f}.jpg`).pathname, 1600);
  if (mode === 'truth') { // read as drawn, except the one whose loose frame cuts a letter
    const s = (n === 'F013' ? readSign : read)(img, [0, 2, 4, 6].map((i) => [c[i] * img.width, c[i + 1] * img.height]), text), b = s.letters.map((g) => flatBox(s, g)), e = [Math.min(...b.map((q) => q[0])), Math.min(...b.map((q) => q[1])), Math.max(...b.map((q) => q[2])), Math.max(...b.map((q) => q[3]))];
    const tight = [[e[0], e[1]], [e[2], e[1]], [e[2], e[3]], [e[0], e[3]]].map(([x, y]) => project(s.flat.H, x, y).map((v) => +v.toFixed(1)));
    fs.writeFileSync(`${out}${n}.truth.json`, JSON.stringify({ text, tight, box: s.letters.map((g) => [g.at, box4(s, g)]), odd: [...check(s)].map((i) => s.letters[i].at) })); return;
  }
  const t = T[n], r = {}, q = t.tight, sz = (a, b) => Math.hypot(q[a][0] - q[b][0], q[a][1] - q[b][1]), W = (sz(0, 1) + sz(3, 2)) / 2, H = (sz(0, 3) + sz(1, 2)) / 2;
  for (const d of STEPS) {
    const u = d / 100, v = (u * W) / H, mix = (x, y) => [0, 1].map((k) => (q[0][k] * (1 - x) + q[1][k] * x) * (1 - y) + (q[3][k] * (1 - x) + q[2][k] * x) * y), frame = [mix(-u, -v), mix(1 + u, -v), mix(1 + u, 1 + v), mix(-u, 1 + v)], t0 = performance.now();
    const s = (plain ? read : readSign)(img, frame, text), odd = check(s), by = new Map(s.letters.map((g, i) => [g.at, [box4(s, g), odd.has(i)]]));
    let ok = 0, quiet = 0, asked = 0; for (const [a, b] of t.box) { const g = by.get(a), good = !!g && same(g[0], b) >= 0.7; ok += good; if (g && g[1]) asked++; else if (g && !good) quiet++; }
    r[d] = { ok, of: t.box.length, quiet, asked, extra: Math.max(0, asked - t.odd.length), ms: Math.round(performance.now() - t0) };
  }
  fs.writeFileSync(`${out}${n}.${mode}.json`, JSON.stringify(r)); console.log(n.padEnd(9), text.slice(0, 22).padEnd(23), STEPS.map((d) => `${r[d].ok}/${r[d].of}${r[d].quiet ? `!${r[d].quiet}` : ''}`.padEnd(9)).join(''), `${Math.max(...STEPS.map((d) => r[d].ms))} ms`);
}, 4);
if (!process.env.SF_CHILD) {
  if (mode === 'truth') { for (const n of ids) T[n] = JSON.parse(fs.readFileSync(`${out}${n}.truth.json`)); fs.writeFileSync(truth, `{\n${Object.entries(T).map(([k, v]) => `"${k}": ${JSON.stringify(v)}`).join(',\n')}\n}\n`); for (const n of ids) console.log(n, T[n].box.length, 'of', T[n].text.replace(/\s/g, '').length, 'odd', T[n].odd.length); } else {
    const R = ids.map((n) => JSON.parse(fs.readFileSync(`${out}${n}.${mode}.json`))); let a = 0, b = 0, c = 0, e = 0, x = 0;
    for (const d of STEPS) { const q = R.map((r) => r[d]), s = (f) => q.reduce((t, v) => t + f(v), 0), whole = s((v) => v.ok === v.of), l = s((v) => v.ok), of = s((v) => v.of), quiet = s((v) => v.quiet); a += whole; b += l; c += of; e += quiet; x += s((v) => v.extra); console.log(`${String(d).padStart(5)}%: ${whole}/${q.length} signs whole, ${l}/${of} letters (${((100 * l) / of).toFixed(1)}%), ${quiet} wrong and not questioned`); }
    console.log(`all: ${a}/${R.length * STEPS.length} signs whole, ${b}/${c} letters (${((100 * b) / c).toFixed(1)}%), ${e} wrong and not questioned, ${x} "?" more than in the good reading`);
  }
}
