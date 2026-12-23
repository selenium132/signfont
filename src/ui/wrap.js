// The WOFF2 container, without the compression.
const KNOWN = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern'];
/** https://www.w3.org/TR/WOFF2/ sections 4 and 5. Tables go in untransformed (version 3 for glyf and loca). */
export function wrap(ttf, brotli) {
  const v = new DataView(ttf.buffer, ttf.byteOffset, ttf.byteLength), n = v.getUint16(4), t = [];
  for (let i = 0; i < n; i++) { const o = 12 + 16 * i; t.push({ tag: String.fromCharCode(...ttf.subarray(o, o + 4)), at: v.getUint32(o + 8), len: v.getUint32(o + 12) }); }
  const l = t.findIndex((q) => q.tag === 'loca'), [loca] = t.splice(l, 1); t.splice(t.findIndex((q) => q.tag === 'glyf') + 1, 0, loca); // loca must follow glyf
  const dir = [], b128 = (x) => { const s = [x & 127]; while ((x >>>= 7)) s.unshift((x & 127) | 128); dir.push(...s); };
  for (const q of t) { const k = KNOWN.indexOf(q.tag), ver = q.tag === 'glyf' || q.tag === 'loca' ? 3 : 0; dir.push((ver << 6) | (k < 0 ? 63 : k)); if (k < 0) dir.push(...[...q.tag].map((c) => c.charCodeAt(0))); b128(q.len); }
  const all = new Uint8Array(t.reduce((s, q) => s + q.len, 0)); let p = 0; for (const q of t) { all.set(ttf.subarray(q.at, q.at + q.len), p); p += q.len; }
  const body = brotli(all), size = (48 + dir.length + body.length + 3) & ~3, out = new Uint8Array(size), o = new DataView(out.buffer);
  o.setUint32(0, 0x774f4632); o.setUint32(4, v.getUint32(0)); o.setUint32(8, size); o.setUint16(12, n); o.setUint32(16, 12 + 16 * n + t.reduce((s, q) => s + ((q.len + 3) & ~3), 0)); o.setUint32(20, body.length); o.setUint16(24, 1);
  out.set(dir, 48); out.set(body, 48 + dir.length); return out;
}
