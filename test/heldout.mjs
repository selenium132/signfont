// Is a rebuilt letter like the one on the sign? Hide each letter in turn, build the font from the rest, and
// overlap the rebuilt letter with the hidden one (both at the same height and width). Next to it: the same
// score for a plain medium pen that never saw the sign.     node test/heldout.mjs [name ...]
import { execFile } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { scanOf, truth } from './util.mjs'; import { build } from '../src/engine/index.js';
import { draw, iou, resizeMask, DEFAULT_PEN } from '../src/engine/pen.js'; import { SKELETON } from '../src/engine/skeleton.js';
/** Letters drawn by the pen carry a blank margin. Left on, it shrinks the letter and understates the score. */
const bare = (q) => { if (!q.m) return q; const w = q.w - 2 * q.m, h = q.h - 2 * q.m, d = new Float32Array(w * h); for (let y = 0; y < h; y++) d.set(q.data.subarray((y + q.m) * q.w + q.m, (y + q.m) * q.w + q.m + w), y * w); return { ...q, w, h, data: d }; };
const T = truth(), args = process.argv.slice(2);
if (args[0] !== '--child') {
  const q = args.length ? args : Object.keys(T), todo = [...q], out = {};
  await Promise.all([0, 1, 2, 3].map(async () => { while (todo.length) { const n = todo.shift(); out[n] = JSON.parse(await new Promise((ok, no) => execFile(process.execPath, [fileURLToPath(import.meta.url), '--child', n], (e, o, r) => (e ? no(new Error(r)) : ok(o))))); } }));
  const all = q.flatMap((n) => out[n].l), mean = (k, l) => (l.reduce((s, x) => s + x[k], 0) / (l.length || 1)).toFixed(3);
  for (const n of q) console.log(n.padEnd(8), 'rebuilt', mean('got', out[n].l), 'plain pen', mean('plain', out[n].l), out[n].l.map((x) => `${x.ch}${x.how === 'parts' ? '*' : ''} ${x.got.toFixed(2)}`).join('  '), out[n].p);
  console.log(`all ${all.length} letters: rebuilt ${mean('got', all)}, plain pen ${mean('plain', all)}   (* = from parts)`);
} else {
  const n = args[1], scan = await scanOf(n, T[n].text), full = build(scan, { complete: false }), l = [];
  for (const ch of Object.keys(full.known)) if (SKELETON[ch]) {
    const m = full.known[ch], f = build({ ...scan, letters: scan.letters.filter((g) => g.ch !== ch) }, { masks: true }), r = f.masks[ch]; if (!r) continue;
    const fit = (q) => iou(resizeMask(bare(q), m.w, m.h), m.data);
    l.push({ ch, how: f.glyph[ch].how, got: fit(r), plain: fit(draw(ch, DEFAULT_PEN, 160)) });
  }
  const p = full.pen; console.log(JSON.stringify({ l, p: `[taper ${p.taper.toFixed(2)} soft ${p.soft} bridge ${p.bridge.toFixed(3)} wob ${p.wob.toFixed(3)} cut ${p.cut} ${p.end} jit ${full.jit.toFixed(3)} serif ${p.serif}]` }));
}
