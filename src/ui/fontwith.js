// The same font with one letter changed, made in the browser. A twin of private.font_with in the database: the same bytes come
// out (test/pass_back_db.mjs compares them). Only the sample uses it, when the database is busy, so that a visitor is never stopped.
const u16 = (f, o) => (f[o] << 8) + f[o + 1], i16 = (f, o) => (u16(f, o) << 16) >> 16, u32 = (f, o) => (f[o] * 2 ** 24 + (f[o + 1] << 16) + (f[o + 2] << 8) + f[o + 3]);
const b16 = (...v) => v.flatMap((x) => [(x >> 8) & 255, x & 255]), b32 = (v) => [Math.floor(v / 2 ** 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
const join = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const pad4 = (f) => join(f, new Uint8Array((4 - (f.length % 4)) % 4)), sum = (f) => { let s = 0; for (let i = 0; i < f.length; i += 4) s = (s + u32(f, i)) % 2 ** 32; return s; };
const bad = (why) => { throw new Error(why); };

/** An outline as TrueType stores it. Refuses what the database would refuse. */
function outline(shape, low, high) {
  const loops = shape?.loops, adv = shape?.adv, xs = [], ys = [], flags = [], ends = []; let area = 0, px = 0, py = 0;
  if (!Array.isArray(loops) || !loops.length || loops.length > 12 || !Number.isInteger(adv) || adv < 40 || adv > 1800) bad('bad_shape');
  for (const l of loops) {
    const n = l.length / 3; if (n < 3 || !Number.isInteger(n) || !l.every(Number.isInteger)) bad('bad_shape');
    for (let i = 0; i < n; i++) {
      const [x, y, on] = l.slice(3 * i, 3 * i + 3), j = (i + 1) % n; if (x < -300 || x > 1700 || y < low || y > high || (on !== 0 && on !== 1)) bad('bad_shape');
      area += x * l[3 * j + 1] - l[3 * j] * y; flags.push(on); xs.push(x); ys.push(y);
    }
    ends.push(xs.length - 1);
  }
  if (xs.length > 400 || area > -2000 || Math.max(...xs) > adv + 200) bad('bad_shape');
  const steps = (list) => list.map((v, i) => v - (i ? list[i - 1] : 0));
  return pad4(join(b16(loops.length, Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), ...ends, 0), flags, b16(...steps(xs), ...steps(ys))));
}

export function fontWith(f, ch, shape, version) {
  const n = u16(f, 4), tags = Array.from({ length: n }, (_, i) => String.fromCharCode(...f.subarray(12 + 16 * i, 16 + 16 * i)));
  const t = Object.fromEntries(tags.map((tag, i) => [tag, f.slice(u32(f, 20 + 16 * i), u32(f, 20 + 16 * i) + u32(f, 24 + 16 * i))])), { head, hhea, maxp, hmtx, loca, name, cmap } = t, put = (to, at, v) => to.set(v, at);
  let g = 0; { const m = u16(cmap, 26), c = ch.codePointAt(0); for (let i = 0; i < m / 2; i++) if (c <= u16(cmap, 34 + 2 * i)) { const s = u16(cmap, 36 + m + 2 * i); if (c >= s) g = (c + u16(cmap, 36 + 2 * m + 2 * i)) & 65535; break; } }
  if (!g) bad('no_letter');
  const body = outline(shape, i16(hhea, 6), i16(hhea, 4)), nc = u16(body, 0), { adv } = shape, glyphs = u16(maxp, 4), a = u32(loca, 4 * g), b = u32(loca, 4 * g + 4);
  t.glyf = join(t.glyf.subarray(0, a), body, t.glyf.subarray(b)); for (let i = g + 1; i <= glyphs; i++) put(loca, 4 * i, b32(u32(loca, 4 * i) + body.length - (b - a)));
  put(hmtx, 4 * g, [...b16(adv), body[2], body[3]]); put(head, 4, b32(version * 65536)); put(head, 8, [0, 0, 0, 0]);
  put(head, 36, b16(Math.min(i16(head, 36), i16(body, 2)), Math.min(i16(head, 38), i16(body, 4)), Math.max(i16(head, 40), i16(body, 6)), Math.max(i16(head, 42), i16(body, 8))));
  put(hhea, 10, b16(Math.max(u16(hhea, 10), adv), Math.min(i16(hhea, 12), i16(body, 2)), Math.min(i16(hhea, 14), adv - i16(body, 6)), Math.max(i16(hhea, 16), i16(body, 6))));
  put(maxp, 6, b16(Math.max(u16(maxp, 6), u16(body, 8 + 2 * nc) + 1), Math.max(u16(maxp, 8), nc)));
  const says = b16(...[...'Version 1.0'].map((c) => c.charCodeAt(0))), hit = name.findIndex((_, i) => says.every((v, k) => name[i + k] === v));
  if (hit >= 0) put(name, hit + 22, b16(...[...String(version % 100).padStart(2, '0')].map((c) => c.charCodeAt(0))));
  const dir = [f.subarray(0, 12)], all = []; let at = 12 + 16 * n;
  tags.forEach((tag, i) => { const part = pad4(t[tag]); dir.push(f.subarray(12 + 16 * i, 16 + 16 * i), b32(sum(part)), b32(at), b32(t[tag].length)); all.push(part); at += part.length; });
  const out = join(...dir, ...all), h = 12 + 16 * tags.indexOf('head'); put(out, u32(out, h + 8) + 8, b32((2981146554 - sum(out) + 2 ** 32) % 2 ** 32));
  return out;
}
/** The record of where each letter came from, with one of them now drawn by `who`. */
export const byHand = (how, ch, who) => ({ ...how, sign: how.sign.replaceAll(ch, ''), parts: how.parts.replaceAll(ch, ''), pen: how.pen.replaceAll(ch, ''), hand: { ...how.hand, [ch]: who } });
