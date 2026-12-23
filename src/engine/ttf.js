// A small TrueType writer: glyf outlines, cmap, metrics, names and a kern table. No dependency.

class Buf {
  constructor() { this.a = []; }
  u8(...v) { for (const x of v) this.a.push(x & 255); return this; }
  u16(...v) { for (const x of v) this.a.push((x >> 8) & 255, x & 255); return this; }
  u32(...v) { for (const x of v) this.a.push((x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255); return this; }
  tag(s) { for (const c of s) this.a.push(c.charCodeAt(0)); return this; }
  get length() { return this.a.length; }
}

/**
 * font = { family, upm, ascent, descent, capHeight, xHeight, italic, glyphs, kern }
 * glyph = { name, codes:[…], advance, contours:[[{x,y}, {x,y}|{cx,cy,x,y}…]] }; the first must be .notdef.
 */
export function writeTTF(font) {
  const { upm, glyphs } = font;
  const glyf = new Buf(), loca = new Buf();
  let X0 = 1e5, Y0 = 1e5, X1 = -1e5, Y1 = -1e5, maxP = 0, maxC = 0, minL = 1e5, minR = 1e5, maxE = -1e5, maxA = 0;
  const boxes = glyphs.map((g) => {
    loca.u32(glyf.length);
    maxA = Math.max(maxA, g.advance);
    const cs = g.contours.map(points).filter((c) => c.length > 2);
    if (!cs.length) return null;
    const all = cs.flat();
    const b = { x0: Math.min(...all.map((p) => p.x)), x1: Math.max(...all.map((p) => p.x)), y0: Math.min(...all.map((p) => p.y)), y1: Math.max(...all.map((p) => p.y)) };
    X0 = Math.min(X0, b.x0); Y0 = Math.min(Y0, b.y0); X1 = Math.max(X1, b.x1); Y1 = Math.max(Y1, b.y1);
    minL = Math.min(minL, b.x0); minR = Math.min(minR, g.advance - b.x1); maxE = Math.max(maxE, b.x1);
    maxP = Math.max(maxP, all.length); maxC = Math.max(maxC, cs.length);
    glyf.u16(cs.length, b.x0, b.y0, b.x1, b.y1);
    let e = -1;
    for (const c of cs) glyf.u16((e += c.length));
    glyf.u16(0);
    for (const p of all) glyf.u8(p.on ? 1 : 0);
    let q = 0;
    for (const p of all) { glyf.u16(p.x - q); q = p.x; }
    q = 0;
    for (const p of all) { glyf.u16(p.y - q); q = p.y; }
    while (glyf.length % 4) glyf.u8(0);
    return b;
  });
  loca.u32(glyf.length);

  const hmtx = new Buf();
  glyphs.forEach((g, i) => hmtx.u16(g.advance, boxes[i] ? boxes[i].x0 : 0));

  const map = [];
  glyphs.forEach((g, i) => (g.codes || []).forEach((c) => map.push([c, i])));
  map.sort((a, b) => a[0] - b[0]);
  const now = Math.floor(Date.now() / 1000) + 2082844800;
  const head = new Buf().u32(0x10000, 0x10000, 0, 0x5f0f3cf5).u16(3, upm).u32(0, now, 0, now)
    .u16(X0, Y0, X1, Y1, font.italic ? 2 : 0, 8, 2, 1, 0);
  const hhea = new Buf().u32(0x10000).u16(font.ascent, font.descent, 0, maxA, minL, minR, maxE, 1, 0, 0, 0, 0, 0, 0, 0, glyphs.length);
  const maxp = new Buf().u32(0x10000).u16(glyphs.length, maxP, maxC, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0);
  const codes = map.map((m) => m[0]);
  const avg = Math.round(glyphs.reduce((s, g) => s + g.advance, 0) / glyphs.length);
  const cjk = codes.some((c) => c >= 0x3040);
  const os2 = new Buf().u16(4, avg, font.weight || 400, 5, 0, 650, 700, 0, 140, 650, 700, 0, 480, 50, 260, 0)
    .u8(0, 0, 0, 0, 0, 0, 0, 0, 0, 0).u32(cjk ? 0x00000003 : 3, cjk ? 0x08060000 : 0, 0, 0).tag('SGNF')
    .u16(font.italic ? 1 : 64, Math.min(0xffff, codes[0] || 32), Math.min(0xffff, codes[codes.length - 1] || 32))
    .u16(font.ascent, font.descent, 0, font.ascent, -font.descent).u32(cjk ? 0x20001 : 1, 0)
    .u16(font.xHeight, font.capHeight, 0, 32, 1);
  const post = new Buf().u32(0x30000, font.italic ? Math.round(-font.italic * 65536) >>> 0 : 0).u16(-100, 50).u32(0, 0, 0, 0, 0);

  const tables = {
    'OS/2': os2, cmap: cmap(map), glyf, head, hhea, hmtx, loca, maxp, name: names(font), post,
  };
  if (font.kern && font.kern.length) tables.kern = kern(font.kern);
  return pack(tables);
}

/** Lines and quads to TrueType points. */
function points(c) {
  const out = [];
  c.forEach((s, i) => {
    if (i && s.cx !== undefined) out.push({ x: s.cx, y: s.cy, on: false });
    const p = out[out.length - 1];
    if (!(p && p.on && p.x === s.x && p.y === s.y)) out.push({ x: s.x, y: s.y, on: true });
  });
  const a = out[0], z = out[out.length - 1];
  if (out.length > 1 && z.on && a.x === z.x && a.y === z.y) out.pop();
  return out;
}

function cmap(map) {
  const bmp = map.filter(([c]) => c < 0xffff);
  const seg = [];
  for (const [c, g] of bmp) {
    const l = seg[seg.length - 1];
    if (l && c === l.end + 1 && g - c === l.delta) l.end = c;
    else seg.push({ start: c, end: c, delta: g - c });
  }
  seg.push({ start: 0xffff, end: 0xffff, delta: 1 });
  const n = seg.length, p = 2 ** Math.floor(Math.log2(n));
  const f4 = new Buf().u16(4, 16 + 8 * n, 0, n * 2, p * 2, Math.log2(p), (n - p) * 2);
  seg.forEach((s) => f4.u16(s.end)); f4.u16(0);
  seg.forEach((s) => f4.u16(s.start)); seg.forEach((s) => f4.u16(s.delta)); seg.forEach(() => f4.u16(0));
  const b = new Buf().u16(0, 2, 0, 3).u32(20).u16(3, 1).u32(20);
  b.a.push(...f4.a);
  return b;
}

function names(f) {
  const ps = f.family.replace(/[^A-Za-z0-9-]/g, '') || 'Signfont';
  const rec = [[1, f.family], [2, 'Regular'], [3, `Signfont:${ps}:${Date.now()}`], [4, f.family], [5, 'Version 1.000'], [6, `${ps}-Regular`], [10, f.note || 'Made with Signfont from a photograph of a sign.']];
  const b = new Buf(), s = new Buf();
  b.u16(0, rec.length, 6 + 12 * rec.length);
  for (const [id, v] of rec) {
    b.u16(3, 1, 0x409, id, v.length * 2, s.length);
    for (let i = 0; i < v.length; i++) s.u16(v.charCodeAt(i));
  }
  b.a.push(...s.a);
  return b;
}

function kern(pairs) {
  const p = pairs.slice(0, 10000).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const n = p.length, k = 2 ** Math.floor(Math.log2(n));
  const b = new Buf().u16(0, 1, 0, 14 + 6 * n, 1, n, k * 6, Math.log2(k), (n - k) * 6);
  for (const [l, r, v] of p) b.u16(l, r, v);
  return b;
}

function sum(a) {
  let s = 0;
  for (let i = 0; i < a.length; i += 4) s = (s + ((a[i] << 24) | ((a[i + 1] || 0) << 16) | ((a[i + 2] || 0) << 8) | (a[i + 3] || 0))) >>> 0;
  return s;
}
function pack(tables) {
  const tags = Object.keys(tables).sort((a, b) => (a < b ? -1 : 1)), n = tags.length, p = 2 ** Math.floor(Math.log2(n));
  const dir = new Buf().u32(0x10000).u16(n, p * 16, Math.log2(p), (n - p) * 16);
  let off = 12 + 16 * n, headAt = 0;
  const body = [];
  for (const t of tags) {
    const a = tables[t].a;
    if (t === 'head') headAt = off;
    dir.tag(t).u32(sum(a), off, a.length);
    body.push(a);
    off += (a.length + 3) & ~3;
  }
  const out = new Uint8Array(off);
  out.set(dir.a, 0);
  let o = dir.length;
  for (const a of body) { out.set(a, o); o += (a.length + 3) & ~3; }
  new DataView(out.buffer).setUint32(headAt + 8, (0xb1b0afba - sum(out)) >>> 0);
  return out.buffer;
}
