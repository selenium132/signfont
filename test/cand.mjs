import { load, truth, quadIoU } from './util.mjs'; import { findBoards } from '../src/engine/index.js';
const T = truth(); for (const n of process.argv.slice(2)) { const img = await load(new URL(`../samples/${n}.jpg`, import.meta.url).pathname); console.log(n, findBoards(img, 12).map((b) => b.score.toFixed(2) + '→' + quadIoU(b.quad, T[n].quad).toFixed(2)).join('  ')); }
