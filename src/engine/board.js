// Take the lettering off a flattened board and measure how the light falls on it, so that new words can be
// painted on the same board.
import { blur, clamp, components } from './img.js';
import { homography, project } from './quad.js';
import { dist2 } from './mend.js';
import { twoInks } from './regain.js';

const lum = (d, o) => 0.3 * d[o] + 0.59 * d[o + 1] + 0.11 * d[o + 2];
const med = (a) => { const s = Float32Array.from(a).sort(); return s.length ? s[s.length >> 1] : 0; };
function grow(mask, w, h, r) { // square dilation, two passes
  const a = new Uint8Array(w * h), b = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0, last = -1e9; x < w; x++) { if (mask[y * w + x]) { last = x; for (let k = Math.max(0, x - r); k < x; k++) a[y * w + k] = 1; } if (x - last <= r) a[y * w + x] = 1; }
  for (let x = 0; x < w; x++) for (let y = 0, last = -1e9; y < h; y++) { if (a[y * w + x]) { last = y; for (let k = Math.max(0, y - r); k < y; k++) b[k * w + x] = 1; } if (y - last <= r) b[y * w + x] = 1; }
  return b;
}

/**
 * The sign's paint that no letter owns: the tail of a Q that hangs below its box, a flake cut off from its letter, and
 * the letters left out (`scan.left`, places in the words). Only paint of the letters' own colour, and either
 * joined to a letter or as thick as a stroke when it lies outside a left-out letter's place, so nails, grain and dirt stay where they are.
 * -> { extra, held }   both 0/1 per board pixel; `held` is the part that belonged to left-out letters
 */
export function strays(scan) {
  const { flat, letters, field, lay, room = 0, shear = 0, left = [] } = scan, { width: w, height: h, data: D } = flat, n = w * h;
  const extra = new Uint8Array(n), held = new Uint8Array(n), own = new Uint8Array(n), paint = new Uint8Array(n);
  if (!field || !letters.length) return { extra, held };
  const to = (x, y) => Math.round(x - room + shear * (h - 1 - y)), W = lay.w, core = [[], [], []], board = [[], [], []], runs = [];
  for (const { m } of letters) for (let y = 0; y < m.h; y++) for (let x = 0, r = 0; x <= m.w; x++) {
    if (x < m.w && m.data[y * m.w + x]) { r++; const X = to(x + m.x0, y + m.y0), Y = y + m.y0; if (X >= 0 && X < w && Y >= 0 && Y < h) { own[Y * w + X] = 1; if (r > 2 && m.data[y * m.w + x + 1] && y % 2) for (let k = 0; k < 3; k++) core[k].push(D[(Y * w + X) * 4 + k]); } } else { if (r > 2) runs.push(r); r = 0; }
  }
  const stem = med(runs) || 4, round = grow(own, w, h, Math.round(1.2 * stem)), close = grow(own, w, h, 3);
  for (let i = 0; i < n; i += 5) if (round[i] && !close[i] && field[((i / w) | 0) * W + Math.min(W - 1, Math.max(0, Math.round((i % w) + room - shear * (h - 1 - ((i / w) | 0)))))] <= 0) for (let k = 0; k < 3; k++) board[k].push(D[i * 4 + k]);
  const a = core.map(med), b = board.map(med), v = a.map((c, k) => c - b[k]), q = v[0] ** 2 + v[1] ** 2 + v[2] ** 2 || 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) if (field[y * W + x] > 0) { // same colour: most of the way from board to paint, and not off to one side
    const X = to(x, y); if (X < 0 || X >= w || own[y * w + X]) continue;
    const o = (y * w + X) * 4, d = [0, 1, 2].map((k) => D[o + k] - b[k]), t = (d[0] * v[0] + d[1] * v[1] + d[2] * v[2]) / q, off = [0, 1, 2].reduce((s, k) => s + (d[k] - t * v[k]) ** 2, 0) / q;
    if (t > 0.4 && t < 1.7 && off < 0.2) paint[y * w + X] = 1;
  }
  const rows = {}; for (const g of letters) (rows[g.m.r] ||= []).push(g);
  const R = Object.fromEntries(Object.entries(rows).map(([r, gs]) => [r, { y0: Math.min(...gs.map((g) => g.m.y0)), y1: Math.max(...gs.map((g) => g.m.y0 + g.m.h)), x0: Math.min(...gs.map((g) => g.m.x0)), x1: Math.max(...gs.map((g) => g.m.x0 + g.m.w)), cap: med(gs.map((g) => g.m.h)) }]));
  // where the left-out letters were: between the neighbours that were found, or past the end of the row
  // (past the end of a row a frame may be of the same colour, so there only whole pieces the size of a letter count)
  const { lab, comps } = components(paint, w, h), fits = (l, cap) => { const c = comps[l - 1]; return c.y1 - c.y0 < 1.4 * cap && c.x1 - c.x0 < 2 * cap && c.x0 > 1 && c.y0 > 1 && c.x1 < w - 1 && c.y1 < h - 1; };
  const clear = (x0, y0, x1, y1, cap = 0) => { for (let y = Math.max(0, Math.round(y0)); y < Math.min(h, y1); y++) for (let x = Math.round(x0); x < x1; x++) { const X = to(x, y); if (X >= 0 && X < w && paint[y * w + X] && (!cap || fits(lab[y * w + X], cap))) held[y * w + X] = extra[y * w + X] = 1; } };
  const run = []; for (const at of [...left].sort((p, c) => p - c)) { const l = run[run.length - 1]; if (l && letters.every((g) => g.at < l[0] || g.at > at)) l[1]++; else run.push([at, 1]); }
  for (const [at, many] of run) {
    const p = letters.filter((g) => g.at < at).pop(), c = letters.find((g) => g.at > at), pr = p && R[p.m.r], cr = c && R[c.m.r], reach = many * 1.35;
    if (p && c && p.m.r === c.m.r) { clear(p.m.x0 + p.m.w, pr.y0 - 0.12 * pr.cap, c.m.x0, pr.y1 + 0.25 * pr.cap); continue; }
    if (p) clear(p.m.x0 + p.m.w, pr.y0 - 0.12 * pr.cap, p.m.x0 + p.m.w + reach * pr.cap, pr.y1 + 0.25 * pr.cap, pr.cap);
    if (c) clear(c.m.x0 - reach * cr.cap, cr.y0 - 0.12 * cr.cap, c.m.x0, cr.y1 + 0.25 * cr.cap, cr.cap);
    if (p && c && cr.y0 - pr.y1 > 0.8 * Math.min(pr.cap, cr.cap)) clear(Math.min(pr.x0, cr.x0), pr.y1, Math.max(pr.x1, cr.x1), cr.y0, Math.min(pr.cap, cr.cap)); // a whole row went unread
  }
  // loose pieces of paint beside the letters
  const thin = grow(paint.map((v) => 1 - v), w, h, Math.max(1, Math.round(stem * 0.2))), thick = comps.map(() => 0);
  for (let i = 0; i < n; i++) if (lab[i] && !thin[i]) thick[lab[i] - 1]++;
  const joined = comps.map(() => false); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (lab[i] && (own[i - 1] || own[i + 1] || own[i - w] || own[i + w])) joined[lab[i] - 1] = true; } // one stroke with a letter, cut away when the row was parted
  const take = comps.map((c, i) => {
    if ((!joined[i] && (c.area < 0.3 * stem * stem || !thick[i])) || c.x0 <= 1 || c.y0 <= 1 || c.x1 >= w - 1 || c.y1 >= h - 1) return false;
    const cx = (c.x0 + c.x1) / 2, cy = (c.y0 + c.y1) / 2, X = cx + room - shear * (h - 1 - cy);
    return Object.values(R).some((r) => c.y1 - c.y0 < 0.7 * r.cap && c.x1 - c.x0 < 0.9 * r.cap && X > r.x0 - 0.1 * r.cap && X < r.x1 + 0.1 * r.cap && cy > r.y0 - 0.1 * r.cap && cy < r.y1 + 0.4 * r.cap);
  });
  for (let i = 0; i < n; i++) if (lab[i] && take[lab[i] - 1]) extra[i] = 1;
  // the tips of serifs are too fine for the paint field, and would be left as specks just outside the letters
  const all = new Uint8Array(n), near = grow(own, w, h, Math.round(0.8 * stem) + 4), shell = grow(own, w, h, 6), cap = med(letters.map((g) => g.m.h));
  for (let i = 0; i < n; i++) if (near[i] && !own[i]) { const o = i * 4, d = [0, 1, 2].map((k) => D[o + k] - b[k]), t = (d[0] * v[0] + d[1] * v[1] + d[2] * v[2]) / q; if (t > 0.3 && t < 1.7 && [0, 1, 2].reduce((s, k) => s + (d[k] - t * v[k]) ** 2, 0) / q < 0.12) all[i] = 1; }
  const tip = components(all, w, h), out = tip.comps.map(() => 0); for (let i = 0; i < n; i++) if (tip.lab[i] && !shell[i]) out[tip.lab[i] - 1]++;
  for (let i = 0; i < n; i++) if (tip.lab[i]) { const c = tip.comps[tip.lab[i] - 1]; if (out[tip.lab[i] - 1] && out[tip.lab[i] - 1] < c.area && Math.max(c.x1 - c.x0, c.y1 - c.y0) < 0.35 * cap) extra[i] = 1; }
  return { extra, held };
}

/**
 * What runs along the letters without being their paint: a painted outline, a drop shadow, a neon tube and the shadow it
 * throws. Left in place it frames the hole, and its colour runs into the fill. Taken: thin things that are not the
 * board's colour, touch the letters and lie mostly beside them. A frame line, a cable or a lamp's shadow goes on past
 * the letters or is thicker than that, and stays.   -> 0/1 per board pixel
 */
export function edging(scan, gone) {
  const { flat, letters } = scan, { width: w, height: h, data: D } = flat, n = w * h, cap = med(letters.map((g) => g.m.h)), out = new Uint8Array(n);
  if (!letters.length) return out;
  const d = dist2(gone, w, h), reach = (0.24 * cap) ** 2, wide = (0.6 * cap) ** 2, pick = (f) => [0, 1, 2].map((k) => { const v = []; for (let i = 0; i < n; i += 3) if (f(i)) v.push(D[i * 4 + k]); return med(v); });
  const b = pick((i) => d[i] > reach && d[i] < wide), a = pick((i) => gone[i]), bb = b[0] ** 2 + b[1] ** 2 + b[2] ** 2 || 1, span = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) || 1;
  const off = (i) => { const o = i * 4, s = clamp((D[o] * b[0] + D[o + 1] * b[1] + D[o + 2] * b[2]) / bb, 0.7, 1.3); return Math.hypot(D[o] - s * b[0], D[o + 1] - s * b[1], D[o + 2] - s * b[2]); };
  const usual = []; for (let i = 0; i < n; i += 7) if (d[i] > reach && d[i] < wide) usual.push(off(i));
  const least = Math.max(0.2 * span, 14, 4 * med(usual)), odd = new Uint8Array(n); for (let i = 0; i < n; i++) if (gone[i] || off(i) > least) odd[i] = 1;
  // thick things are not edging: find their middles, grow them back, and take them away
  const t = Math.max(3, 0.085 * cap), rest = odd.map((v, i) => (v && !gone[i] ? 1 : 0)), core = dist2(rest.map((v) => 1 - v), w, h), thick = dist2(core.map((v) => (v > t * t ? 1 : 0)), w, h);
  for (let i = 0; i < n; i++) if (thick[i] <= (t + 1.5) ** 2) rest[i] = 0;
  const { lab, comps } = components(rest, w, h), by = comps.map(() => [0, 0]);
  for (let i = 0; i < n; i++) if (lab[i]) { const c = by[lab[i] - 1]; if (d[i] <= 9) c[0]++; if (d[i] < reach) c[1]++; }
  const take = comps.map((c, i) => by[i][0] > 2 && by[i][1] > 0.7 * c.area);
  for (let i = 0; i < n; i++) if (lab[i] && take[lab[i] - 1] && d[i] < reach) out[i] = 1;
  return out;
}

/**
 * A painted outline or a block shadow is a band of one colour all along the letters, however long it runs on into the next
 * letter's. So look at what touches the paint: if most of it is one colour, and neither the paint's nor the board's, take
 * what is of that colour and joined to the letters. Twice, for an outline with a shadow behind it.   -> 0/1 per board pixel
 */
export function banding(scan, gone) {
  const { flat, letters } = scan, { width: w, height: h, data: D } = flat, n = w * h, cap = med(letters.map((g) => g.m.h)), out = new Uint8Array(n), all = Uint8Array.from(gone);
  const of = (f) => { const v = [[], [], []]; for (let i = 0; i < n; i += 2) if (f(i)) for (let k = 0; k < 3; k++) v[k].push(D[i * 4 + k]); return v; }, far = (o, c) => Math.hypot(D[o] - c[0], D[o + 1] - c[1], D[o + 2] - c[2]), apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  if (!letters.length) return { out, bands: 0 };
  const d0 = dist2(gone, w, h), inkV = of((i) => gone[i]), inks = twoInks(inkV, [128, 128, 128]) || [inkV.map(med)], board = of((i) => d0[i] > (0.3 * cap) ** 2 && d0[i] < (0.7 * cap) ** 2).map(med); let bands = 0;
  for (let turn = 0; turn < 2; turn++) {
    const d = turn ? dist2(all, w, h) : d0, lo = Math.max(2, 0.015 * cap) ** 2, hi = Math.max(3.5, 0.03 * cap) ** 2, ring = of((i) => d[i] > lo && d[i] <= hi); if (ring[0].length < 60) break;
    const c = ring.map(med), next = of((i) => d[i] > (0.07 * cap) ** 2 && d[i] < (0.15 * cap) ** 2).map(med), ends = apart(c, next), fromBoard = turn ? ends : Math.max(ends, apart(c, board)), // what lies behind it, or for a deep shadow the board
      fromInk = Math.min(...inks.map((q) => apart(c, q))); if (fromBoard < 45 || fromInk < 45) break;
    const near = Math.min(0.5 * fromBoard, 0.5 * fromInk, 90); let like = 0, seen = 0; for (let i = 0; i < n; i += 2) if (d[i] > lo && d[i] <= hi) { seen++; if (far(i * 4, c) < near) like++; } if (like < 0.55 * seen) break;
    const most = (0.3 * cap) ** 2, ok = (i) => !all[i] && d0[i] < most && (far(i * 4, c) < near || d[i] <= lo); // the blurred seam between paint and outline comes too
    let front = []; for (let i = w; i < n - w; i++) if (all[i]) front.push(i);
    while (front.length) { const next = []; for (const i of front) for (const s of [1, -1, w, -w]) { const j = i + s; if (j >= 0 && j < n && ok(j)) { all[j] = out[j] = 1; next.push(j); } } front = next; }
    bands++;
  }
  return { out, bands };
}

/** Is the sign painted in two colours, or its letters outlined or shadowed? Said before a font is made: such signs come out less well. */
export function twoTone(scan) {
  const { flat, letters, room = 0, shear = 0 } = scan, { width: w, height: h, data: D } = flat, gone = new Uint8Array(w * h), core = [[], [], []];
  for (const { m } of letters) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.data[y * m.w + x]) { const Y = y + m.y0, X = Math.round(x + m.x0 - room + shear * (h - 1 - Y)); if (X < 0 || Y < 0 || X >= w || Y >= h) continue; gone[Y * w + X] = 1; if (x > 1 && x < m.w - 2 && y % 2 && m.data[y * m.w + x - 2] && m.data[y * m.w + x + 2]) for (let k = 0; k < 3; k++) core[k].push(D[(Y * w + X) * 4 + k]); }
  return { two: !!twoInks(core, boardC(flat, gone)), band: banding(scan, gone).bands > 0 };
}

/**
 * -> { clean, mask, shade, ink, neon, area, paint }
 * clean  RGBA of the board with the lettering gone     mask   what was filled, 0..255
 * shade  light on the board, 1 = its usual brightness   area   where words may go, in board pixels
 */
export function strip(scan) {
  const { flat, letters, room = 0, shear = 0 } = scan, { width: w, height: h, data: D } = flat, n = w * h;
  const ink = new Uint8Array(n), box = [w, h, 0, 0];
  let tall = 0;
  for (const { m } of letters) {
    tall = Math.max(tall, m.h);
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.data[y * m.w + x]) {
      const Y = y + m.y0, X = Math.round(x + m.x0 - room + shear * (h - 1 - Y));
      if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
      ink[Y * w + X] = 1;
      if (X < box[0]) box[0] = X; if (X > box[2]) box[2] = X; if (Y < box[1]) box[1] = Y; if (Y > box[3]) box[3] = Y;
    }
  }
  const loose = strays(scan), gone = ink.map((v, i) => v | loose.extra[i]), band = banding(scan, gone); for (let i = 0; i < n; i++) gone[i] |= band.out[i];
  const bare = gone.slice(), beside = edging(scan, gone); // light is measured from the letters themselves: the edging of a lit tube is its own light
  for (let i = 0; i < n; i++) gone[i] |= beside[i];
  for (let i = 0; i < n; i++) if (loose.held[i]) { const X = i % w, Y = (i / w) | 0; if (X < box[0]) box[0] = X; if (X > box[2]) box[2] = X; }
  const L = new Float32Array(n);
  for (let i = 0; i < n; i++) L[i] = lum(D, i * 4);
  // light spilling off a neon tube reaches far past the letter, on a board that is dark elsewhere
  const px = Math.max(2, Math.round(Math.min(w, h) / 130)), near = grow(bare, w, h, px * 2), wide = grow(bare, w, h, px * 5), far = grow(gone, w, h, px * 14);
  const pick = (f) => { const v = []; for (let i = 0; i < n; i += 3) if (f(i)) v.push(L[i]); return med(v); };
  const inkL = pick((i) => ink[i]), haloL = pick((i) => wide[i] && !near[i]), boardL = pick((i) => !far[i]);
  const neon = boardL < 60 && inkL > 110 && haloL - boardL > 14;
  // the colour of the spill, at full strength
  const halo = [0, 1, 2].map((k) => { const v = []; if (neon) for (let i = 0; i < n; i += 3) if (wide[i] && !near[i]) v.push(D[i * 4 + k]); return med(v); }), top = Math.max(1, ...halo), glow = neon ? halo.map((v) => Math.round((255 * v) / top)) : null;
  const mask = neon ? far : grow(gone, w, h, px + 3);

  const clean = fill(flat, L, ink, mask, letters, neon, px);
  const C = new Float32Array(n);
  for (let i = 0; i < n; i++) C[i] = lum(clean, i * 4);
  const usual = med(C.filter((_, i) => i % 5 === 0)) || 1, soft = blur(C, w, h, Math.max(1, px * 0.7)), shade = new Float32Array(n);
  for (let i = 0; i < n; i++) shade[i] = clamp((soft[i] + 12) / (usual + 12), 0.3, 1.35);

  // paint does not always take the light the board does (ribs, streaks and stains under it): measure how much it follows
  const lit = [], bx = Math.max(6, px * 5), cells = new Map();
  for (const { m } of letters) for (let y = 2; y < m.h - 2; y += 2) for (let x = 2; x < m.w - 2; x += 2) { const o = y * m.w + x; if (!(m.data[o] && m.data[o - 2] && m.data[o + 2] && m.data[o - 2 * m.w] && m.data[o + 2 * m.w])) continue; const Y = y + m.y0, X = Math.round(x + m.x0 - room + shear * (h - 1 - Y)); if (X < 0 || X >= w) continue; const i = Y * w + X, c = `${(X / bx) | 0},${(Y / bx) | 0}`; if (!cells.has(c)) cells.set(c, [[], []]); cells.get(c)[0].push(L[i]); cells.get(c)[1].push(shade[i]); }
  for (const [a, b] of cells.values()) if (a.length > 5) lit.push([Math.log(med(b)), Math.log(med(a) + 8)]);
  if (!neon && lit.length > 10) { const m = (j) => lit.reduce((q, v) => q + v[j], 0) / lit.length, a = m(0), b = m(1); let ab = 0, aa = 0; for (const v of lit) { ab += (v[0] - a) * (v[1] - b); aa += (v[0] - a) ** 2; } const k = clamp(ab / (aa || 1), 0, 1); for (let i = 0; i < n; i++) shade[i] = shade[i] ** k; }

  // paint colour, with the light taken back out
  const core = [[], [], []];
  for (const { m } of letters) for (let y = 2; y < m.h - 2; y += 2) for (let x = 2; x < m.w - 2; x += 2) {
    const o = y * m.w + x; if (!(m.data[o] && m.data[o - 2] && m.data[o + 2] && m.data[o - 2 * m.w] && m.data[o + 2 * m.w])) continue;
    const Y = y + m.y0, X = Math.round(x + m.x0 - room + shear * (h - 1 - Y)), i = Y * w + X; if (X < 0 || X >= w) continue;
    for (let k = 0; k < 3; k++) core[k].push(D[i * 4 + k] / (neon ? 1 : shade[i]));
  }
  // letters in two colours: new words take the one there is more of, and the other is not mistaken for worn paint
  const two = neon ? null : twoInks(core, boardC(flat, gone)), color = (two ? two[0] : core.map(med)).map((v) => clamp(Math.round(v), 0, 255));
  const paint = neon || two ? null : weather(scan, D, clean, shade, color, w, h);
  return { clean, mask, shade, two: !!two, bands: band.bands, ink: color, neon, glow, paint, area: room_(C, w, h, box, tall), box, tall, width: w, height: h };
}

const boardC = ({ width: w, height: h, data: D }, gone) => { const v = [[], [], []]; for (let i = 0; i < w * h; i += 5) if (!gone[i]) for (let k = 0; k < 3; k++) v[k].push(D[i * 4 + k]); return v.map(med); };

/** Where words may go: from the old lettering outwards until a frame line, an edge or the margin. */
function room_(C, w, h, [x0, y0, x1, y1], tall) {
  const row = (y) => { const v = []; for (let x = x0; x <= x1; x += 3) v.push(C[y * w + x]); return med(v); }, col = (x) => { const v = []; for (let y = y0; y <= y1; y += 3) v.push(C[y * w + x]); return med(v); };
  const go = (at, step, end, f) => {
    const hist = []; let a = at;
    for (; step > 0 ? a < end : a > end; a += step) { const v = f(a), k = hist[Math.max(0, hist.length - 7)]; if (k !== undefined && Math.abs(v - k) > 16 + 0.06 * k) return [a, true]; hist.push(v); }
    return [end, false];
  };
  const mx = w * 0.08, my = h * 0.08, gap = tall * 0.13;
  const inn = ([a, hit], s, from) => { const v = Math.round(a - s * (hit ? gap : gap * 0.3)); return s < 0 ? Math.min(v, from) : Math.max(v, from); };
  const L = inn(go(x0, -1, mx, col), -1, x0), R = inn(go(x1, 1, w - mx, col), 1, x1), T = inn(go(y0, -1, my, row), -1, y0), B = inn(go(y1, 1, h - my, row), 1, y1);
  return [L, T, R, B];
}

/**
 * Fill the holes the letters leave. Two sources say what is under a letter: another piece of the same board
 * (grain, ribs, streaks) and the light and shadow that can be seen on the paint itself. Both are used as
 * gradients, and the edges of the hole fix the level, so no seam shows.
 */
function fill(flat, L, ink, mask, letters, neon, px) {
  const { width: w, height: h, data: D } = flat, n = w * h, out = Uint8ClampedArray.from(D);
  const idx = []; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (mask[y * w + x]) idx.push(y * w + x);
  const at = new Int32Array(n).fill(0); // where each hole pixel borrows its texture
  // one donor offset per block of the hole, chosen by how well the board around the block agrees
  const ring = grow(mask, w, h, px * 2), soft = blur(L, w, h, px * 3), bw = Math.max(12, px * 9), bh = Math.max(24, Math.round(h / 7)), blocks = new Map();
  for (const i of idx) { const k = Math.floor((i % w) / bw) + ',' + Math.floor(i / w / bh); if (!blocks.has(k)) blocks.set(k, []); blocks.get(k).push(i); }
  const lost = [];
  for (const [key, hole] of blocks) {
    const [bx, by] = key.split(',').map(Number), pts = [];
    for (let y = Math.max(1, by * bh - px * 4); y < Math.min(h - 1, (by + 1) * bh + px * 4); y += 3) for (let x = Math.max(1, bx * bw - px * 3); x < Math.min(w - 1, (bx + 1) * bw + px * 3); x += 2) if (ring[y * w + x] && !mask[y * w + x]) pts.push(y * w + x);
    if (pts.length < 12) { lost.push([key, hole]); continue; }
    const few = Math.max(1, Math.floor(pts.length / 60)), far = Math.max(1, Math.floor(hole.length / 40));
    let low = Infinity, bestAt = [0, 0];
    const rate = (dx, dy) => {
      if (Math.abs(dx) + Math.abs(dy) < px * 6) return;
      let bad = 0, seen = 0;
      for (let q = 0; q < hole.length; q += far) { const i = hole[q], X = (i % w) + dx, Y = ((i / w) | 0) + dy; seen++; if (X < 2 || Y < 2 || X >= w - 2 || Y >= h - 2 || mask[Y * w + X]) bad++; }
      let e = (bad / seen) * 60; if (e > low) return;
      let m = 0; const diff = [];
      for (let q = 0; q < pts.length; q += few) { const i = pts[q], X = (i % w) + dx, Y = ((i / w) | 0) + dy; if (X < 0 || Y < 0 || X >= w || Y >= h || mask[Y * w + X]) { e += 24 / (pts.length / few); continue; } const d = L[Y * w + X] - L[i]; diff.push(d); m += d; }
      if (diff.length < 5) return; m /= diff.length;
      let v = 0; for (const d of diff) v += Math.min(30, Math.abs(d - m)); e += v / diff.length + 0.08 * Math.abs(m) + 0.004 * (Math.abs(dx) + Math.abs(dy)) / px;
      if (e < low) { low = e; bestAt = [dx, dy]; }
    };
    const g = Math.max(5, px); for (let dy = -Math.floor(h * 0.6); dy <= h * 0.6; dy += g) for (let dx = -Math.floor(w * 0.3); dx <= w * 0.3; dx += g) rate(dx, dy);
    const [cx, cy] = bestAt; for (let dx = -g; dx <= g; dx++) for (const dy of [-3, 0, 3]) rate(cx + dx, cy + dy);
    const o = bestAt[1] * w + bestAt[0]; for (const i of hole) at[i] = o;
    blocks.set(key, o);
  }
  for (const [key, hole] of lost) { const [x, y] = key.split(',').map(Number); let o = 0; for (const [a, b] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { const v = blocks.get(`${x + a},${y + b}`); if (typeof v === 'number') { o = v; break; } } for (const i of hole) at[i] = o; }
  // light seen on the paint: usable where the paint is bright enough to show it
  const bright = med(idx.filter((i) => ink[i]).map((i) => L[i])) || 1, inkLog = blur(Float32Array.from(L, (v) => Math.log(v + 14)), w, h, Math.max(1, px * 0.6)), inner = new Uint8Array(n);
  { const off = new Uint8Array(n); for (let i = 0; i < n; i++) off[i] = ink[i] ? 0 : 1; const o2 = grow(off, w, h, px + 1); for (let i = 0; i < n; i++) inner[i] = o2[i] ? 0 : 1; }
  // ... and only if it rises and falls with the board next to it; otherwise it is the brush, not the sun
  const useInk = !neon && bright > 70 && agree();
  function agree() {
    const c = px * 8, cells = new Map();
    for (let i = 0; i < n; i += 2) if (inner[i] || !mask[i]) { const k = Math.floor((i % w) / c) + 4096 * Math.floor(i / w / c); let e = cells.get(k); if (!e) cells.set(k, (e = [0, 0, 0, 0])); if (inner[i]) { e[0] += inkLog[i]; e[1]++; } else { e[2] += Math.log(L[i] + 14); e[3]++; } }
    const p = [...cells.values()].filter((e) => e[1] > 8 && e[3] > 8).map((e) => [e[0] / e[1], e[2] / e[3]]); if (p.length < 8) return false;
    const mean = (j) => p.reduce((s, q) => s + q[j], 0) / p.length, a = mean(0), b = mean(1); let ab = 0, aa = 0, bb = 0;
    for (const q of p) { ab += (q[0] - a) * (q[1] - b); aa += (q[0] - a) ** 2; bb += (q[1] - b) ** 2; }
    return ab / Math.sqrt(aa * bb || 1) > 0.5 && Math.sqrt(bb / p.length) > 0.06;
  }
  // a step between neighbours counts the same from both sides, otherwise the errors pile up into blotches
  const K = neon ? 40 : 24, lg = [0, 1, 2].map((k) => { const v = new Float32Array(n); for (let i = 0; i < n; i++) v[i] = Math.log(D[i * 4 + k] + K); return v; }), slow = Float32Array.from(soft, (v) => Math.log(v + K));
  // a crack, a stain's rim or a cable's shadow belongs where it is; only the board's common grain is borrowed
  const steps = []; for (let i = w + 1; i < n - w; i += 7) if (!mask[i] && !mask[i + 1] && !mask[i + w]) steps.push(Math.abs(lg[1][i] - lg[1][i + 1]), Math.abs(lg[1][i] - lg[1][i + w]));
  const most = Math.min(0.3, 3.5 * med(steps) + 0.004);
  const donor = (o, i, j, k, low) => { const a = i + o, b = j + o; if (a < 0 || b < 0 || a >= n || b >= n || mask[a] || mask[b]) return 0; if (Math.max(Math.abs(lg[0][a] - lg[0][b]), Math.abs(lg[1][a] - lg[1][b]), Math.abs(lg[2][a] - lg[2][b])) > most) return 0; return lg[k][a] - lg[k][b] - (low ? slow[a] - slow[b] : 0); };
  const step2 = (i, j, k) => {
    const lit = useInk && inner[i] && inner[j], q = lit ? inkLog[i] - inkLog[j] : 0, use = lit && Math.abs(q) < 0.12;
    const oi = mask[i] ? at[i] : at[j], oj = mask[j] ? at[j] : at[i];
    return (donor(oi, i, j, k, use) + donor(oj, i, j, k, use)) / 2 + (use ? q : 0);
  };
  const N = [1, -1, w, -w], m = idx.length;
  for (let k = 0; k < 3; k++) {
    // nothing under the letters is brighter or darker than the board is elsewhere
    const seen = []; for (let i = 0; i < n; i += 11) if (!mask[i]) seen.push(lg[k][i]); seen.sort((a, b) => a - b); const lo = seen[Math.floor(seen.length * 0.02)] ?? -9, hi = seen[Math.floor(seen.length * 0.96)] ?? 9;
    const u = lg[k].slice(), g = new Float32Array(n);
    for (const i of idx) { let v = 0; for (const d of N) v += step2(i, i + d, k); g[i] = v; }
    // start from the edges inwards, then relax
    const known = new Uint8Array(n); for (let i = 0; i < n; i++) known[i] = mask[i] ? 0 : 1;
    let front = idx.slice(); while (front.length) { const next = [], set = []; for (const i of front) { let s = 0, c = 0; for (const d of N) if (known[i + d]) { s += u[i + d]; c++; } if (c) set.push([i, s / c]); else next.push(i); } if (!set.length) break; for (const [i, v] of set) { u[i] = v; known[i] = 1; } front = next; }
    const om = 1.94;
    for (let it = 0; it < 200; it++) for (let q = 0; q < m; q++) { const i = idx[it & 1 ? m - 1 - q : q]; u[i] += om * ((u[i + 1] + u[i - 1] + u[i + w] + u[i - w] + g[i]) / 4 - u[i]); }
    for (const i of idx) out[i * 4 + k] = Math.exp(clamp(u[i], lo, hi)) - K;
  }
  return out;
}

/**
 * How the sign's own paint has worn, laid out over the whole board so new words can wear the same way.
 * Inside each old letter we measure, pixel by pixel, how much paint is left and how much lighter or darker it is
 * than its colour. Scraps of that, a stroke wide, are then sewn together at random: every scrap is real wear at its
 * real size, and a scrap already used costs more, so the pattern does not repeat. -> { left, tone, worn }
 */
function weather(scan, D, clean, shade, color, w, h) {
  const { letters, room = 0, shear = 0 } = scan, n = w * h, runs = [];
  for (const { m } of letters) for (let y = 1; y < m.h; y += 3) for (let x = 0, r = 0; x <= m.w; x++) if (x < m.w && m.data[y * m.w + x]) r++; else { if (r > 2) runs.push(r); r = 0; }
  if (!runs.length) return null;
  const stem = med(runs), r = Math.max(1, Math.round(stem * 0.24));
  // the letters as painted: gaps narrower than half a stroke are damage, wider ones are the letter's shape
  const whole = new Uint8Array(n), own = new Uint8Array(n), notch = [];
  let nicks = 0;
  for (const { m, ch } of letters) {
    const p = r + 1, W = m.w + 2 * p, H = m.h + 2 * p, a = new Uint8Array(W * H);
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.data[y * m.w + x]) a[(y + p) * W + x + p] = 1;
    const shut = grow(grow(a, W, H, r).map((v) => 1 - v), W, H, r), gap = new Uint8Array(W * H), air = components(a.map((v) => 1 - v), W, H), sea = air.lab[0];
    for (let i = 0; i < W * H; i++) { gap[i] = !a[i] && !shut[i] ? 1 : 0; }
    // the biggest holes of a letter that has eyes are its eyes
    const eyes = new Set([...air.comps.keys()].map((k) => k + 1).filter((k) => k !== sea).sort((x, y) => air.comps[y - 1].area - air.comps[x - 1].area).slice(0, /[B8&]/.test(ch) ? 2 : /[ADOPQR0469abdegopq]/.test(ch) ? 1 : 0));
    // a hole closed in by paint is damage; one open to the outside may be the letter's own corner, or a stencil's bridge
    const put = (i) => { const x = i % W, y = (i / W) | 0, Y = y - p + m.y0, X = Math.round(x - p + m.x0 - room + shear * (h - 1 - Y)); return X < 0 || Y < 0 || X >= w || Y >= h ? -1 : Y * w + X; };
    for (let i = 0; i < W * H; i++) if (a[i]) { const q = put(i); if (q >= 0) own[q] = whole[q] = 1; } else if (air.lab[i] !== sea && !eyes.has(air.lab[i]) && air.comps[air.lab[i] - 1].area < 0.9 * stem * stem) { const q = put(i); if (q >= 0) whole[q] = 1; }
    const g = components(gap, W, H), parts = g.comps.map(() => ({ px: [], rim: new Uint8Array(W * H) }));
    for (let i = 0; i < W * H; i++) if (g.lab[i]) { const c = parts[g.lab[i] - 1]; c.px.push(i); for (const d of [1, -1, W, -W]) if (!a[i + d] && !gap[i + d]) c.rim[i + d] = 1; }
    for (const c of parts) if (components(grow(c.rim, W, H, 1), W, H).comps.length < 2) { notch.push(...c.px.map(put).filter((q) => q >= 0)); nicks += c.px.length > 0.004 * stem * stem ? 1 : 0; }
  }

  if (nicks > 6 * letters.length) for (const q of notch) whole[q] = 1; // open notches are read as damage only when there are more of them than letters have corners
  const edge = Math.max(1, Math.round(stem * 0.05)), hole = whole.map((v) => 1 - v), rim = grow(hole, w, h, edge), left = new Float32Array(n).fill(1), tone = new Float32Array(n);
  let gone = 0, all = 0;
  for (let i = 0; i < n; i++) if (whole[i]) {
    const o = i * 4; let a = 0, b = 0; for (let k = 0; k < 3; k++) { const d = color[k] * shade[i] - clean[o + k]; a += d * (D[o + k] - clean[o + k]); b += d * d; }
    const v = b > 300 ? clamp((a / b - 0.2) / 0.6, 0, 1) : own[i];
    left[i] = v; tone[i] = v > 0.9 ? clamp(lum(D, o) - shade[i] * (0.3 * color[0] + 0.59 * color[1] + 0.11 * color[2]), -22, 22) : 0;
    if (!rim[i]) { all++; gone += v < 0.5 ? 1 : 0; }
  }
  const worn = all ? gone / all : 0, flakes = worn > 0.002;
  // scraps: squares that lie inside a stroke
  const P = Math.max(6, Math.round(stem * 0.62)), lap = Math.max(2, Math.round(P * 0.34)), step = P - lap, sum = new Int32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) for (let x = 0, q = 0; x < w; x++) { q += rim[y * w + x] ? 1 : 0; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + q; }
  const bits = [], jump = Math.max(1, Math.round(P / 7));
  for (let y = 0; y + P < h; y += jump) for (let x = 0; x + P < w; x += jump) if (sum[(y + P) * (w + 1) + x + P] - sum[y * (w + 1) + x + P] - sum[(y + P) * (w + 1) + x] + sum[y * (w + 1) + x] <= 0.06 * P * P) bits.push({ x, y, used: 0 });
  if (bits.length < 12) return null; // strokes too thin to learn from
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const L = new Float32Array(n).fill(1), T = new Float32Array(n), set = new Uint8Array(n);
  for (let Y = 0; Y < h; Y += step) for (let X = 0; X < w; X += step) {
    let low = Infinity, take = null;
    for (let t = 0; t < 26; t++) {
      const b = bits[(rnd() * bits.length) | 0], fx = rnd() < 0.5, fy = rnd() < 0.5; let e = 0, c = 0;
      for (let y = 0; y < P; y += 2) for (let x = 0; x < (y < lap ? P : lap); x += 2) { const i = (Y + y) * w + X + x; if (X + x >= w || Y + y >= h || !set[i]) continue; const j = (b.y + (fy ? P - 1 - y : y)) * w + b.x + (fx ? P - 1 - x : x); e += Math.abs(L[i] - left[j]) + Math.abs(T[i] - tone[j]) / 60; c++; }
      e = (c ? e / c : 0) + 0.1 * b.used; if (e < low) { low = e; take = { b, fx, fy }; }
    }
    const { b, fx, fy } = take; for (const q of bits) if (Math.abs(q.x - b.x) < P / 2 && Math.abs(q.y - b.y) < P / 2) q.used++;
    for (let y = 0; y < P && Y + y < h; y++) for (let x = 0; x < P && X + x < w; x++) {
      const i = (Y + y) * w + X + x, j = (b.y + (fy ? P - 1 - y : y)) * w + b.x + (fx ? P - 1 - x : x);
      const k = set[i] ? Math.min(X ? (x + 1) / lap : 1, Y ? (y + 1) / lap : 1, 1) : 1; // cross-fade over the lap, then harden
      L[i] += (left[j] - L[i]) * k; T[i] += (tone[j] - T[i]) * k; set[i] = 1;
    }
  }
  return { left: flakes ? L.map((v) => clamp((v - 0.5) * 1.7 + 0.5, 0, 1)) : null, tone: T, worn };
}

/** The paint for new words: ink colour under this board's light, with the sign's own wear. RGBA, size of the board. */
export function paintMap(b) {
  const { width: w, height: h, shade, ink, neon, paint } = b, n = w * h, out = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) { const s = neon ? 1 : shade[i], t = paint ? paint.tone[i] : 0; for (let k = 0; k < 3; k++) out[i * 4 + k] = ink[k] * s + t; out[i * 4 + 3] = paint?.left ? 255 * paint.left[i] : 255; }
  return out;
}

/** The cleaned board as seen in the photo: an RGBA patch, clear wherever the photo is left alone. -> {x,y,width,height,data} */
export function patch(img, quad, b) {
  const { width: w, height: h, clean, mask } = b, back = homography(quad, [[0, 0], [w, 0], [w, h], [0, h]]), fwd = homography([[0, 0], [w, 0], [w, h], [0, h]], quad);
  const M = blur(Float32Array.from(mask), w, h, 1);
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y += 3) for (let x = 0; x < w; x += 3) if (mask[y * w + x]) { const [u, v] = project(fwd, x, y); x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
  x0 = Math.max(0, Math.floor(x0 - 5)); y0 = Math.max(0, Math.floor(y0 - 5)); x1 = Math.min(img.width, Math.ceil(x1 + 5)); y1 = Math.min(img.height, Math.ceil(y1 + 5));
  const W = x1 - x0, H = y1 - y0, data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [u, v] = project(back, x + x0 + 0.5, y + y0 + 0.5), X = clamp(u - 0.5, 0, w - 1.001), Y = clamp(v - 0.5, 0, h - 1.001), i = X | 0, j = Y | 0, p = X - i, q = Y - j, o = j * w + i, t = (y * W + x) * 4;
    if (u < 0 || v < 0 || u > w || v > h) continue;
    for (let k = 0; k < 3; k++) data[t + k] = (clean[o * 4 + k] * (1 - p) + clean[(o + 1) * 4 + k] * p) * (1 - q) + (clean[(o + w) * 4 + k] * (1 - p) + clean[(o + w + 1) * 4 + k] * p) * q;
    data[t + 3] = 255 * clamp(((M[o] * (1 - p) + M[o + 1] * p) * (1 - q) + (M[o + w] * (1 - p) + M[o + w + 1] * p) * q) * 2.6, 0, 1);
  }
  return { x: x0, y: y0, width: W, height: H, data };
}
