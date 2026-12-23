// Are the rebuilt letters as heavy as the sign's own? For each sign: median width of the strokes in the letters that were on
// it, and in the same letters drawn by the fitted pen, across (v) and down (h).   node test/weight.mjs [name ...]
import { scanFor, truth, each } from './util.mjs'; import { build } from '../src/engine/index.js'; import { draw } from '../src/engine/pen.js'; import { R } from '../src/engine/parts.js'; 
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };

/** Median length of the ink runs in a mask, in pixels: across (v, the stems) and down (h, the bars). */
function runs(m) {
  const go = (n, len, at) => {
    const out = [];
    for (let i = Math.round(0.08 * n); i < 0.92 * n; i++) {
      let s = 0; for (let k = 0; k <= len; k++) { const v = k < len ? at(i, k) : 0; if (v > 0.5) s += 1; else if (s) { if (s > 2) out.push(s); s = 0; } }
    }
    return med(out);
  };
  return { v: go(m.h, m.w, (y, x) => m.data[y * m.w + x]), h: go(m.w, m.h, (x, y) => m.data[y * m.w + x]) };
}
const T = truth(), names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(T);
await each(import.meta.url, names, [], async (n) => {
  const f = build(await scanFor(n, T[n]), {}), r = [];
  for (const [c, m] of Object.entries(f.known)) { if (!/[A-Za-z0-9]/.test(c)) continue; const d = draw(c, { ...f.pen, wob: 0 }, R, { width: m.w / R }); r.push([c, runs(m), runs(d)]); }
  console.log(n.padEnd(8), 'pen', f.pen.v.toFixed(3), f.pen.h.toFixed(3), r.map(([c, a, b]) => `${c} ${(a.v / b.v).toFixed(2)}/${(a.h / b.h).toFixed(2)}`).join('  '), '  (sign / pen, across/down)');
});
