// Reads the outlines back out of a .ttf that Signfont wrote, so that one letter can be shown, redrawn and compared.
// A shape is { adv, box: [x0, y0, x1, y1], loops: [[x, y, on, x, y, on, ...], ...] } in font units, y upwards.
const NS = 'http://www.w3.org/2000/svg';

export function openFont(bytes) {
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), at = {};
  for (let i = 0; i < d.getUint16(4); i++) {
    const o = 12 + 16 * i, tag = String.fromCharCode(...bytes.subarray(o, o + 4));
    at[tag] = d.getUint32(o + 8);
  }
  const wide = d.getUint16(at.hhea + 34), index = new Map(), seg = at.cmap + d.getUint32(at.cmap + 8);
  const n = d.getUint16(seg + 6) / 2, u16 = (k, i) => d.getUint16(seg + 14 + k * 2 * n + (k ? 2 : 0) + 2 * i);
  for (let i = 0; i < n; i++) {
    for (let c = u16(1, i); c <= u16(0, i) && c < 0xffff; c++) index.set(String.fromCharCode(c), (c + u16(2, i)) & 0xffff);
  }
  const pairs = new Map();
  if (at.kern) for (let i = 0, o = at.kern + 18; i < d.getUint16(at.kern + 10); i++, o += 6) pairs.set(d.getUint32(o), d.getInt16(o + 4));

  const read = (g) => {
    const adv = d.getUint16(at.hmtx + 4 * Math.min(g, wide - 1)), from = d.getUint32(at.loca + 4 * g), to = d.getUint32(at.loca + 4 * g + 4);
    if (from === to) return { adv, box: [0, 0, 0, 0], loops: [] };
    let o = at.glyf + from; const count = d.getInt16(o), box = [2, 4, 6, 8].map((k) => d.getInt16(o + k)), ends = [];
    o += 10; for (let i = 0; i < count; i++, o += 2) ends.push(d.getUint16(o));
    const total = ends.at(-1) + 1; o += 2 + d.getUint16(o);
    const on = bytes.subarray(o, o + total), xs = [], ys = []; o += total; // Signfont writes one flag a point and never packs coordinates
    for (const list of [xs, ys]) for (let i = 0, v = 0; i < total; i++, o += 2) list.push((v += d.getInt16(o)));
    let start = 0;
    const loops = ends.map((e) => { const loop = []; for (; start <= e; start++) loop.push(xs[start], ys[start], on[start] & 1); return loop; });
    return { adv, box, loops };
  };
  return { ascent: d.getInt16(at.hhea + 4), descent: d.getInt16(at.hhea + 6), has: (c) => index.has(c), shape: (c) => read(index.get(c) ?? 0), kern: (a, b) => pairs.get(index.get(a) * 65536 + index.get(b)) || 0, same: (a, b) => index.get(a) === index.get(b) };
}

/** TrueType points as an SVG path: between two curve points there is an unwritten point halfway. */
export function pathOf(loops, dx = 0) {
  let out = '';
  for (const l of loops) {
    const p = []; for (let i = 0; i < l.length; i += 3) p.push({ x: l[i] + dx, y: -l[i + 1], on: l[i + 2] });
    const half = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, on: 1 });
    const k = p.findIndex((q) => q.on), run = k < 0 ? [half(p.at(-1), p[0]), ...p] : [...p.slice(k), ...p.slice(0, k)];
    out += `M${run[0].x} ${run[0].y}`;
    for (let i = 1; i <= run.length; i++) {
      const q = run[i % run.length];
      if (q.on) { out += `L${q.x} ${q.y}`; continue; }
      const next = run[(i + 1) % run.length], to = next.on ? next : half(q, next);
      out += `Q${q.x} ${q.y} ${to.x} ${to.y}`; if (next.on) i++;
    }
    out += 'Z';
  }
  return out;
}

/** Where the ink really reaches, [x0, y0, x1, y1]. Control points lie outside the curve, so the box in the file is too big. */
export function extent(loops) {
  const e = [1e9, 1e9, -1e9, -1e9], see = (x, y) => { e[0] = Math.min(e[0], x); e[1] = Math.min(e[1], y); e[2] = Math.max(e[2], x); e[3] = Math.max(e[3], y); };
  for (const l of loops) for (let i = 0, n = l.length; i < n; i += 3) {
    if (l[i + 2]) { see(l[i], l[i + 1]); continue; }
    const near = (j) => { const k = (i + j + n) % n; return l[k + 2] ? [l[k], l[k + 1]] : [(l[k] + l[i]) / 2, (l[k + 1] + l[i + 1]) / 2]; }, a = near(-3), b = near(3);
    for (let t = 0; t <= 1; t += 0.125) see((1 - t) ** 2 * a[0] + 2 * t * (1 - t) * l[i] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * l[i + 1] + t * t * b[1]);
  }
  return e;
}

/** Words set in the font, with some letters swapped for new shapes: { '9': shape }. */
export function setLine(font, text, swap = {}) {
  let x = 0, before = '', d = ''; const marked = [];
  for (const c of text) {
    const key = Object.keys(swap).find((k) => font.same(k, c)), s = key ? swap[key] : font.shape(c);
    x += before ? font.kern(before, c) : 0;
    if (key) marked.push([x, s.adv]);
    d += pathOf(s.loops, x); x += s.adv; before = c;
  }
  return { d, wide: x, marked };
}

export function svg(d, box, label) {
  const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  s.setAttribute('viewBox', box.join(' ')); p.setAttribute('d', d); s.append(p);
  if (label) { s.setAttribute('role', 'img'); s.setAttribute('aria-label', label); } else s.setAttribute('aria-hidden', 'true');
  return s;
}
