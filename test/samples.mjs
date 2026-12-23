// Runs the pipeline on the twelve sample signs and scores it against the drawing data.
//   node test/samples.mjs [--png dir] [--jobs 4] [name ...]     signs are independent, so they run in parallel processes
// A letter counts as found when its box overlaps the drawn one by 0.7 IoU or more and carries the right character.
import fs from 'node:fs';
import { load, truth, quadIoU } from './util.mjs';
import { chooseBoard, boxOf, read, build, toTTF } from '../src/engine/index.js';
import { pathOf } from '../src/engine/trace.js';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const args = process.argv.slice(2), child = args.includes('--child') && args.splice(args.indexOf('--child'), 1);
const ji = args.indexOf('--jobs'), jobs = ji >= 0 ? +args.splice(ji, 2)[1] : 4;
const pi = args.indexOf('--png'), png = pi >= 0 ? args.splice(pi, 2)[1] : null;
const T = truth(), names = args.length ? args : Object.keys(T);
fs.mkdirSync(new URL('../out/', import.meta.url), { recursive: true });
const rows = [], sum = { n: 0, typed: 0, blind: 0 };
const boundsOf = (q) => { const x = q.map((p) => p[0]), y = q.map((p) => p[1]), a = Math.min(...x), b = Math.max(...x), c = Math.min(...y), d = Math.max(...y); return [[a, c], [b, c], [b, d], [a, d]]; };
const score = (scan, t) => {
  const used = new Set(); let ok = 0; const bad = [];
  for (const l of t.letters) {
    const hit = scan.letters.find((g, i) => { if (used.has(i) || g.ch !== l.ch) return false; if (quadIoU(boundsOf(boxOf(scan, g)), l.box ||= boundsOf(l.quad)) < 0.7 && quadIoU(boxOf(scan, g), l.quad) < 0.7) return false; used.add(i); return true; });
    if (hit) ok++; else bad.push(l.ch);
  }
  return { ok, bad: bad.join('') };
};
if (!child) {
  const queue = [...names], done = {};
  await Promise.all(Array.from({ length: Math.min(jobs, names.length) }, async () => {
    while (queue.length) {
      const n = queue.shift();
      done[n] = await new Promise((ok, no) => execFile(process.execPath, [fileURLToPath(import.meta.url), '--child', ...(png ? ['--png', png] : []), n], { maxBuffer: 1e8 }, (e, out, err) => (e ? no(new Error(`${n}: ${err}`)) : ok(JSON.parse(out)))));
    }
  }));
  for (const n of names) { rows.push(done[n].row); for (const k in sum) sum[k] += done[n].sum[k]; }
}
if (child) for (const n of names) {
  const t = T[n], img = await load(new URL(`../samples/${n}.jpg`, import.meta.url).pathname), t0 = performance.now();
  const b = chooseBoard(img, t.text), typed = read(img, b.quad, t.text, b), t1 = performance.now(), bb = chooseBoard(img, ''), blind = read(img, bb.quad, '', bb);
  const a = score(typed, t), c = score(blind, t), t2 = performance.now(), f = build(typed), ttf = toTTF(f, `Signfont ${n}`), t3 = performance.now();
  fs.writeFileSync(new URL(`../out/${n}.ttf`, import.meta.url), Buffer.from(ttf));
  sum.n += t.letters.length; sum.typed += a.ok; sum.blind += c.ok;
  const g = Object.values(f.glyph), k = (h) => g.filter((q) => q.how === h).length;
  rows.push({ sign: n, board: quadIoU(b.quad, t.quad).toFixed(2), typed: `${a.ok}/${t.letters.length}`, miss: a.bad, blind: `${c.ok}/${t.letters.length}`, read: blind.text, how: typed.how, sign_: k('sign'), parts: k('parts'), pen: k('pen'), fit: f.fit.toFixed(2), slant: f.slant.toFixed(2), P: `v${f.pen.v.toFixed(2)} h${f.pen.h.toFixed(2)} n${f.pen.cut ? 'cut' : f.pen.n} ${f.pen.end} s${f.pen.serif} w${f.pen.wide.toFixed(2)}`, ms: Math.round(t1 - t0 + t3 - t2) });
  if (png) {
    const lines = ['ABCDEFGHIJKLMNOPQRS', 'TUVWXYZ0123456789&?!', ...(f.wantLower ? ['abcdefghijklmnopqrstuvwxyz'] : []), ...(/[ぁ-ヿ]/.test(t.text) ? ['コーヒー'] : [])];
    let y = 760, body = '', W = 0; const C = { sign: '#111', parts: '#0b57d0', pen: '#c5221f' };
    for (const l of lines) { let x = 40; for (const ch of l) { const q = f.glyph[ch]; if (!q) { x += 200; continue; } body += `<path fill="${C[q.how]}" d="${pathOf(q.contours, 1, -1, x, y)}"/>`; x += q.advance + 40; } W = Math.max(W, x); y += 1000; }
    fs.mkdirSync(png, { recursive: true }); const { default: sharp } = await import('sharp'); await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${y - 700}" width="1500"><rect width="100%" height="100%" fill="#fff"/>${body}</svg>`)).png().toFile(`${png}/${n}.png`);
  }
}
if (child) console.log(JSON.stringify({ row: rows[0], sum }));
else {
console.table(rows);
console.log(`letters found with the words typed in: ${sum.typed}/${sum.n} (${(100 * sum.typed / sum.n).toFixed(1)}%)   reading unaided: ${sum.blind}/${sum.n} (${(100 * sum.blind / sum.n).toFixed(1)}%)`);
}
