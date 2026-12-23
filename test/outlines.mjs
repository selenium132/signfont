// Every traced loop must still cover what the mask covered: draws each letter with many pens, traces it,
// and compares signed area. A lost loop shows up at once.
import { draw, DEFAULT_PEN } from '../src/engine/pen.js';
import { contours, loopArea, trace } from '../src/engine/trace.js';
import { SKELETON } from '../src/engine/skeleton.js';
let bad = 0, n = 0;
export const areaOf = (cs) => cs.reduce((s, c) => { let a = 0, p = c[0]; const pts = [p]; for (let i = 1; i < c.length; i++) { const q = c[i]; if (q.cx !== undefined) for (let t = 0.125; t < 1; t += 0.125) pts.push({ x: (1 - t) ** 2 * p.x + 2 * t * (1 - t) * q.cx + t * t * q.x, y: (1 - t) ** 2 * p.y + 2 * t * (1 - t) * q.cy + t * t * q.y }); pts.push(q); p = q; } pts.forEach((u, i) => { const v = pts[(i + 1) % pts.length]; a += u.x * v.y - v.x * u.y; }); return s + a / 2; }, 0);
const R = 160;
for (const v of [0.05, 0.1, 0.17, 0.25, 0.32]) for (const end of ['flat', 'round']) for (const cut of [false, true]) for (const wide of [0.6, 1]) for (const ch in SKELETON) {
  const d = draw(ch, { ...DEFAULT_PEN, v, h: v * 0.9, end, cut, wide }, R, { m: 2 });
  const want = Math.abs(contours(d).reduce((s, l) => s + loopArea(l), 0)) * (700 / R) ** 2, got = Math.abs(areaOf(trace(d, R, 700, 1, {})));
  n++; if (Math.abs(got - want) > 0.08 * want + 250) { bad++; if (bad < 12) console.log(ch, v, end, cut, wide, Math.round(want), Math.round(got)); }
}
console.log(`outlines that lost or gained area: ${bad}/${n}`); process.exitCode = bad ? 1 : 0;
