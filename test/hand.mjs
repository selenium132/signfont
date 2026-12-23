/** What a hand does: the way round a 9 in one stroke, with a shake in it. */
function shakyNine(w, seed) {
  const way = [[w, 430], [w * 0.8, 325], [w * 0.45, 295], [w * 0.12, 345], [0, 460], [w * 0.08, 590], [w * 0.47, 655], [w * 0.88, 600], [w, 460], [w, 260], [w * 0.84, 105], [w * 0.47, 50], [w * 0.1, 100]], pts = [];
  for (let i = 0; i < way.length - 1; i++) { const [a, p, q, z] = [-1, 0, 1, 2].map((d) => way[Math.max(0, Math.min(way.length - 1, i + d))]); for (let t = 0; t < 1; t += 0.12) pts.push([0, 1].map((d) => 0.5 * (2 * p[d] + (q[d] - a[d]) * t + (2 * a[d] - 5 * p[d] + 4 * q[d] - z[d]) * t * t + (3 * p[d] - a[d] - 3 * q[d] + z[d]) * t ** 3))); }
  return pts.map(([x, y], i) => [x + 7 * Math.sin(i / 5 + seed) + 3 * Math.sin(i * 1.9 + seed), y + 7 * Math.sin(i / 6 + 2 * seed) + 3 * Math.sin(i * 1.7)]);
}
/** Draw it on the open drawing board, `w` font units wide. `each(x, y)` runs after every point: the film takes its pictures there. */
export async function draw(p, w, seed, each = async () => {}) {
  const r = await p.locator('.drawing').boundingBox(), at = ([x, y]) => [r.x + ((x + 540 - w / 2) / 1080) * r.width, r.y + ((860 - y) / 1080) * r.height], pts = shakyNine(w, seed).map(at);
  await p.mouse.move(...pts[0]); await p.mouse.down(); for (const q of pts) { await p.mouse.move(...q); await each(...q); } await p.mouse.up();
}
/** An F as a sign painter would do it on the thick-and-thin sample: the thick stem down, then the thin arms with the other brush. `adv` is the width of the letter it replaces. */
export async function drawF(p, adv, seed = 1, each = async () => {}) {
  const r = await p.locator('.drawing').boundingBox(), at = ([x, y]) => [r.x + ((x + 540 - adv / 2) / 1080) * r.width, r.y + ((860 - y) / 1080) * r.height];
  for (const [brush, a, b] of [['Thick', [172, 697], [172, 4]], ['Thin', [40, 692], [468, 690]], ['Thin', [468, 690], [525, 560]], ['Thin', [230, 410], [365, 410]], ['Thin', [365, 478], [365, 345]], ['Thin', [40, 9], [310, 9]]]) {
    await p.click(`.under >> text="${brush}"`);
    const q = Array.from({ length: 24 }, (_, i) => [0, 1].map((d) => a[d] + ((b[d] - a[d]) * i) / 23 + 3 * Math.sin(i / 3 + seed + d))).map(at);
    await p.mouse.move(...q[0]); await p.mouse.down(); for (const z of q) { await p.mouse.move(...z); await each(...z); } await p.mouse.up();
  }
}
