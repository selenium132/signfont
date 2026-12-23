// From a flat picture of a board to one mask per character.
import { blur, channels, otsu, components, clamp } from './img.js';
import { draw, DEFAULT_PEN, resizeMask } from './pen.js';
import { SKELETON, UPPER, DIGITS, LOWER } from './skeleton.js';

export const isCJK = (c) => /[\u3040-\u30ff\u3400-\u9fff\uff66-\uff9f]/.test(c);

/**
 * Several ways to tell paint from board. Each returns a field that is positive on the lettering.
 * No single rule survives shadow, dirt, neon and low contrast, so we try them all and let the letters vote.
 */
export function hypotheses(flat) {
  const { width: w, height: h } = flat;
  const { L, A, B } = channels(flat);
  const out = [];
  const s = Math.max(0.6, h / 420);
  const push = (name, f, t, sign) => {
    const g = new Float32Array(f.length);
    for (let i = 0; i < g.length; i++) g[i] = sign * (f[i] - (t.length ? t[i] : t));
    out.push({ name, field: g });
  };
  const chan = [['light', blur(L, w, h, s)], ['red-green', blur(A, w, h, s * 1.4)], ['blue-yellow', blur(B, w, h, s * 1.4)]];
  // colour share, which a shadow leaves alone
  const share = new Float32Array(L.length);
  for (let i = 0; i < L.length; i++) share[i] = (A[i] + 0.7 * B[i]) / (L[i] + 0.12);
  chan.push(['colour share', blur(share, w, h, s * 1.4)]);
  for (const [name, f] of chan) {
    const o = otsu(f);
    if (o.sep < 0.35) continue;
    push(`${name} +`, f, o.t, 1); push(`${name} -`, f, o.t, -1);
  }
  // brightness against its own neighbourhood, at two scales: copes with a shadow falling across the board
  const lg = Float32Array.from(chan[0][1], (v) => Math.log(v + 0.06));
  for (const k of [0.22, 0.5]) {
    const m = blur(lg, w, h, h * k);
    const d = new Float32Array(lg.length);
    for (let i = 0; i < d.length; i++) d[i] = lg[i] - m[i];
    const pos = Float32Array.from(d.filter((v) => v > 0)), neg = Float32Array.from(d.filter((v) => v < 0));
    if (pos.length) push(`local light ${k}`, d, otsu(pos).t * 0.85, 1);
    if (neg.length) push(`local dark ${k}`, d, otsu(neg).t * 0.85, -1);
  }
  // the very brightest pixels: tubes of light
  const mid = otsu(chan[0][1]).t, top = chan[0][1].filter((v) => v > mid);
  if (top.length) push('glow', chan[0][1], otsu(top).t, 1);
  return out.map((o) => ({ ...o, w, h }));
}

/**
 * Components that could be lettering, grouped into lines. Letters are first judged against the tallest on the board.
 * When what that leaves out still forms rows of its own, a second layout includes them: a sign may carry a small line
 * under a large one. The caller reads both and keeps the better.
 */
function layouts(hyp, vertical) {
  const { w, h, field } = hyp;
  const mask = new Uint8Array(w * h);
  let on = 0;
  for (let i = 0; i < mask.length; i++) if (field[i] > 0) { mask[i] = 1; on++; }
  if (on < 0.004 * mask.length || on > 0.62 * mask.length) return [];
  let { lab, comps } = components(mask, w, h);
  const touches = (c) => (c.x0 <= 1) + (c.y0 <= 1) + (c.x1 >= w - 1) + (c.y1 >= h - 1);
  comps = comps.filter((c) => {
    const cw = c.x1 - c.x0, ch = c.y1 - c.y0;
    if (c.area < 0.00025 * w * h) return false;
    if (touches(c) >= 2 || (touches(c) && (cw > 0.5 * w || ch > 0.6 * h || cw < 0.02 * w || ch < 0.06 * h))) return false;
    if (cw > 0.94 * w && ch > 0.7 * h) return false;
    if (cw > 0.7 * w && ch < 0.08 * h) return false; // rules and frame lines
    return true;
  });
  if (!comps.length || comps.length > 90) return [];
  const big = Math.max(...comps.map((c) => (vertical ? c.x1 - c.x0 : c.y1 - c.y0)));
  const from = (c) => (vertical ? c.x0 : c.y0), to = (c) => (vertical ? c.x1 : c.y1), size = (c) => to(c) - from(c), half = (c) => (from(c) + to(c)) / 2;
  // the tall ones make the lines, by overlap
  const rows = (cs) => {
    const lines = [];
    for (const c of cs.sort((a, b) => (vertical ? b.x0 - a.x0 : a.y0 - b.y0))) {
      const a = from(c), b = to(c), l = lines.find((q) => Math.min(b, q.b) - Math.max(a, q.a) > 0.5 * Math.min(b - a, q.b - q.a));
      if (l) { l.c.push(c); l.a = Math.min(l.a, a); l.b = Math.max(l.b, b); } else lines.push({ a, b, c: [c] });
    }
    return lines;
  };
  const done = (lines) => { // hand each small piece to its nearest line
    const used = new Set(lines.flatMap((l) => l.c)), off = (l, m) => (m < l.a ? l.a - m : m > l.b ? m - l.b : 0) / (l.b - l.a);
    lines = lines.map((l) => ({ ...l, c: [...l.c] }));
    for (const c of comps) {
      if (used.has(c)) continue;
      const m = half(c), near = lines.filter((q) => m > q.a - 0.3 * (q.b - q.a) && m < q.b + 0.25 * (q.b - q.a)), l = near.find((q) => !off(q, m)) || near[0];
      if (l && c.area > 0.0025 * (l.b - l.a) ** 2) l.c.push(c);
    }
    return { lab, w, h, lines: vertical ? lines.sort((a, b) => b.a - a.a) : lines.sort((a, b) => a.a - b.a), size: big };
  };
  const lines = rows(comps.filter((c) => size(c) > 0.42 * big)), out = [done(lines)], more = [...lines];
  for (let left = comps.filter((c) => size(c) <= 0.42 * big); ;) {
    left = left.filter((c) => size(c) > 0.12 * big && !more.some((l) => half(c) > l.a && half(c) < l.b));
    if (left.length < 3) break;
    const top = Math.max(...left.map(size)), tall = left.filter((c) => size(c) > 0.6 * top), found = rows(tall).filter((l) => l.c.length > 2);
    more.push(...found); left = left.filter((c) => !tall.includes(c));
  }
  if (more.length > lines.length) out.push(done(more));
  return out;
}

/** Cut a line into slices: at every gap, and at thin necks inside ink where touching letters may part. */
function slices(lay, line, vertical) {
  const { lab, w, h } = lay;
  const ids = new Set(line.c.map((c) => c.id));
  const u0 = Math.min(...line.c.map((c) => (vertical ? c.y0 : c.x0))), u1 = Math.max(...line.c.map((c) => (vertical ? c.y1 : c.x1)));
  const v0 = Math.max(0, Math.min(...line.c.map((c) => (vertical ? c.x0 : c.y0)))), v1 = Math.max(...line.c.map((c) => (vertical ? c.x1 : c.y1)));
  const n = u1 - u0, H = line.b - line.a;
  const col = new Float32Array(n);
  for (let u = 0; u < n; u++) for (let v = v0; v < v1; v++) if (ids.has(lab[vertical ? (u + u0) * w + v : v * w + u + u0])) col[u]++;
  const cuts = [{ u: 0, ink: 0 }];
  for (let u = 1; u < n; u++) {
    if (col[u] === 0) {
      let e = u;
      while (e < n && col[e] === 0) e++;
      cuts.push({ u: Math.round((u + e) / 2), gap: e - u, ink: 0 });
      u = e;
    }
  }
  const gaps = [...cuts, { u: n }];
  const extra = [];
  const r = Math.max(2, Math.round(H * 0.07));
  for (let g = 0; g + 1 < gaps.length; g++) {
    if (gaps[g + 1].u - gaps[g].u < 0.75 * H) continue;
    const cand = [];
    for (let u = gaps[g].u + Math.round(0.14 * H); u < gaps[g + 1].u - 0.14 * H; u++) {
      let low = col[u] > 0 && col[u] < 0.42 * H;
      for (let k = -r; k <= r && low; k++) if (col[u + k] < col[u] || (col[u + k] === col[u] && k < 0)) low = false;
      if (low) cand.push({ u, ink: col[u] / H, gap: 0 });
    }
    extra.push(...cand.sort((a, b) => a.ink - b.ink).slice(0, 7));
  }
  const all = [...cuts, ...extra].sort((a, b) => a.u - b.u);
  const s = all.map((c, i) => ({ a: c.u, b: i + 1 < all.length ? all[i + 1].u : n, ink: c.ink, gap: c.gap || 0 }));
  return { s: s.filter((q) => q.b > q.a), u0, v0, v1, ids, H };
}

function cropMask(lay, sl, a, b, vertical) {
  const { lab, w } = lay;
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  const inside = (x, y) => sl.ids.has(lab[y * w + x]);
  const [X0, X1, Y0, Y1] = vertical ? [sl.v0, sl.v1, sl.u0 + a, sl.u0 + b] : [sl.u0 + a, sl.u0 + b, sl.v0, sl.v1];
  for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) if (inside(x, y)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const W = x1 - x0 + 1, H = y1 - y0 + 1, d = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (inside(x + x0, y + y0)) d[y * W + x] = 1;
  return { x0, y0, w: W, h: H, data: d, clipX: [X0, X1], clipY: [Y0, Y1] };
}

// --- reading: compare a shape with every letter drawn by a few pens -------------------------------
const GW = 16, GH = 22;
const STYLES = [{ v: 0.17, h: 0.15 }, { v: 0.27, h: 0.22 }, { v: 0.08, h: 0.08, end: 'round' }, { v: 0.2, h: 0.18, cut: true, wide: 0.8 }, { v: 0.17, h: 0.1, serif: 0.07 }, { v: 0.16, h: 0.14, wide: 0.62, n: 3 }];
let TPL = null;
function templates() {
  if (TPL) return TPL;
  TPL = {};
  for (const ch of UPPER + DIGITS + LOWER + "!?&") {
    TPL[ch] = STYLES.map((s) => {
      const d = draw(ch, { ...DEFAULT_PEN, ...s }, 44);
      return { v: norm({ w: d.w, h: d.h, data: d.data }), asp: Math.log(d.w / d.h), tall: d.y1 - d.y0 };
    });
  }
  return TPL;
}
function norm(m) {
  const g = blur(resizeMask(m, GW, GH), GW, GH, 0.9);
  let s = 0, q = 0;
  for (const v of g) s += v;
  s /= g.length;
  for (let i = 0; i < g.length; i++) { g[i] -= s; q += g[i] * g[i]; }
  q = Math.sqrt(q) || 1;
  for (let i = 0; i < g.length; i++) g[i] /= q;
  return g;
}
/** 0 = same shape, about 1 = unrelated. `rel` = height relative to the line. */
function shapeCost(m, ch, rel) { // a long sign asks about the same piece and letter many times
  const seen = (m.seen ||= {});
  return (seen[ch] ??= measure(m, ch, rel));
}
function measure(m, ch, rel) {
  if (isCJK(ch)) {
    const asp = m.w / m.h;
    const flatOk = 'ーー一'.includes(ch);
    if (flatOk) return asp > 2 || asp < 0.5 ? 0.15 : 0.7;
    const side = Math.max(m.w, m.h) / (m.line || m.h);
    return 0.22 + 0.5 * Math.abs(Math.log(clamp(asp, 0.2, 5))) * 0.6 + 0.6 * Math.max(0, 0.55 - side) + 0.8 * Math.max(0, side - 1.25);
  }
  if (!SKELETON[ch]) return 0.5;
  const T = templates()[ch];
  if (!T) return SKELETON[ch].r < 0.35 ? 0.3 + Math.max(0, rel - 0.5) * (ch === '!' || ch === '/' ? 0 : 1) : 0.45;
  const la = Math.log(m.w / m.h);
  if (SKELETON[ch].r === 0 && ch !== 'i' && ch !== '!') { // plain strokes: only proportion and solidity say anything
    let ink = 0;
    for (const v of m.data) ink += v;
    ink /= m.data.length;
    return clamp(Math.max(0, la + 1.05) * 0.8 + (1 - ink) * 0.9, 0, 1) + (rel < 0.7 ? 0.3 : 0);
  }
  m.n = m.n || norm(m);
  let best = 9;
  for (const t of T) {
    let dot = 0;
    for (let i = 0; i < t.v.length; i++) dot += t.v[i] * m.n[i];
    const c = 1 - dot + 0.35 * Math.max(0, Math.abs(la - t.asp) - 0.25);
    if (c < best) best = c;
  }
  if (/[A-Z0-9]/.test(ch) && rel < 0.7) best += (0.7 - rel) * 1.2;
  return best;
}

/**
 * Line up slices with characters. With known text this decides which pieces belong to which letter,
 * joins broken strokes and parts touching ones. Without text it also reads.
 */
function align(lay, text, vertical) {
  const rows = (lay.rows ||= lay.lines.map((l) => slices(lay, l, vertical)));
  const S = rows.flatMap((sl, r) => sl.s.map((q, i) => ({ ...q, r, first: i === 0 })));
  const N = S.length, chars = text ? [...text] : null, MAXK = 9;
  if (N > 120 || (chars && N > 14 + 5 * chars.length)) return null; // confetti, not lettering
  const memo = (lay.memo ||= []); // shared when the same layout is read in another case
  const piece = (i, k) => {
    const key = i * 16 + k;
    if (memo[key] !== undefined) return memo[key];
    const sl = rows[S[i].r], m = cropMask(lay, sl, S[i].a, S[i + k - 1].b, vertical);
    let join = 0;
    for (let j = i + 1; j < i + k; j++) join += S[j].ink ? 0.0 : 0.05 + 0.9 * (S[j].gap / sl.H);
    const v = m && { ...m, line: sl.H, rel: (vertical ? m.w : m.h) / sl.H, join, cut: S[i].ink ? 0.06 + S[i].ink * 0.5 : 0, r: S[i].r };
    memo[key] = v;
    return v;
  };
  const span = (i, k) => S[i + k - 1].b - S[i].a;
  const alphabet = UPPER + DIGITS + 'abdefghjkmnpqrty';
  if (!chars) {
    // best reading, any number of letters
    const D = new Float64Array(N + 1).fill(Infinity), back = [];
    D[0] = 0;
    for (let i = 0; i < N; i++) if (D[i] < Infinity) {
      for (let k = 1; k <= MAXK && i + k <= N && S[i + k - 1].r === S[i].r; k++) {
        const m = piece(i, k);
        if (!m || (k > 1 && span(i, k) > 1.7 * m.line)) break;
        let c = 9, ch = '';
        for (const a of alphabet) { const q = shapeCost(m, a, m.rel) + (a === 'I' || a === '1' ? 0.1 : 0) + (/\d/.test(a) ? 0.02 : /[a-z]/.test(a) ? 0.05 : 0); if (q < c) { c = q; ch = a; } }
        const t = D[i] + (c + m.join + m.cut) * Math.max(0.4, Math.min(1.4, m.w / m.line)) + 0.03;
        if (t < D[i + k]) { D[i + k] = t; back[i + k] = [i, k, ch, c]; }
      }
      const m = piece(i, 1), t = D[i] + (m ? 0.35 * Math.min(1, m.w / m.line + 0.15) : 0);
      if (t < D[i + 1]) { D[i + 1] = t; back[i + 1] = [i, 1, '', 0]; }
    }
    const got = [];
    for (let j = N; j > 0;) { const [i, k, ch, c] = back[j]; if (ch) got.unshift({ ch, cost: c, m: piece(i, k) }); j = i; }
    if (!got.length) return null;
    return { got, cost: got.reduce((s, g) => s + g.cost, 0) / got.length, missing: 0 };
  }
  const M = chars.length, W = N + 1;
  const D = new Float64Array((M + 1) * W).fill(Infinity), back = new Array((M + 1) * W);
  D[0] = 0;
  for (let c = 0; c <= M; c++) for (let i = 0; i <= N; i++) {
    const d = D[c * W + i];
    if (d === Infinity) continue;
    const relax = (c2, i2, t, b) => { if (t < D[c2 * W + i2]) { D[c2 * W + i2] = t; back[c2 * W + i2] = b; } };
    if (i < N) { const m = piece(i, 1); relax(c, i + 1, d + (m ? 0.16 + 0.8 * Math.min(1, (m.w * m.h) / (m.line * m.line) * 1.5) : 0), [c, i, 1, false]); }
    if (c < M) {
      relax(c + 1, i, d + 1.15, [c, i, 0, false]);
      for (let k = 1; k <= MAXK && i + k <= N && S[i + k - 1].r === S[i].r; k++) {
        const m = piece(i, k);
        if (!m || (k > 1 && span(i, k) > 1.9 * m.line)) break;
        relax(c + 1, i + k, d + shapeCost(m, chars[c], m.rel) + m.join * (isCJK(chars[c]) ? 0.5 : 1) + m.cut, [c, i, k, true]);
      }
    }
  }
  const got = [];
  let missing = 0;
  for (let c = M, i = N; c || i;) {
    const [pc, pi, k, hit] = back[c * W + i];
    if (hit) { const m = piece(pi, k); got.unshift({ ch: chars[pc], at: pc, cost: shapeCost(m, chars[pc], m.rel), m }); } else if (pc < c) missing++;
    c = pc; i = pi;
  }
  return { got, cost: D[M * W + N] / M, missing };
}

/** Slide every row sideways so that leaning letters stand up: x' = x - s * (rows up from the bottom) + room. */
function shearField(hyp, s) {
  const { w, h, field } = hyp, room = s > 0 ? Math.ceil(s * h) : 0, W = w + Math.ceil(Math.abs(s) * h), out = new Float32Array(W * h).fill(-1);
  for (let y = 0; y < h; y++) {
    const d = room - s * (h - 1 - y);
    for (let X = 0; X < W; X++) { const x = X - d, i = Math.floor(x), f = x - i; if (i >= 0 && i + 1 < w) out[y * W + X] = field[y * w + i] * (1 - f) + field[y * w + i + 1] * f; }
  }
  return { ...hyp, field: out, w: W, shear: s, room };
}

/** People type a sign's words in whatever case comes naturally. The other ways the same words may be painted. */
function otherCases(text) {
  const title = text.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()), plain = text.replace(/\s+/g, '');
  return [...new Set([text.toUpperCase(), title, text.toLowerCase()].map((t) => t.replace(/\s+/g, '')))].filter((t) => t !== plain && t.length === plain.length);
}

/** Try every hypothesis and keep the one whose letters read best. */
export function findLetters(flat, text, { only, lean = true } = {}) {
  const plain = text ? text.replace(/\s+/g, '') : '';
  const cjk = plain && [...plain].some(isCJK);
  const vertical = !!cjk && flat.height > 1.5 * flat.width;
  let best = null;
  const tried = [], hyps = hypotheses(flat), laid = [];
  const go = (hyp, extra) => {
    for (const lay of layouts(hyp, vertical)) { laid.push([hyp, lay, extra]); judge(hyp, lay, extra, plain); }
  };
  const judge = (hyp, lay, extra, words) => {
    const a = align(lay, words, vertical);
    if (!a || !a.got.length) return;
    let cost = a.cost + extra;
    if (!plain) { // without text, prefer readings that cover the board with several confident letters
      const cover = a.got.reduce((s, g) => s + g.m.w * g.m.h, 0) / (flat.width * flat.height);
      cost += 0.5 / a.got.length + Math.max(0, 0.12 - cover) * 2;
    }
    tried.push({ name: hyp.name, shear: hyp.shear || 0, cost });
    if (!best || cost < best.cost) best = { ...a, cost, hyp, lay, vertical, words };
  };
  if (only) { // the small copy already told us which ways of seeing the ink work on this sign
    for (const o of only) { const h = hyps.find((q) => q.name === o.name); if (h) go(o.shear ? shearField(h, o.shear) : h, o.shear ? 0.03 : 0); }
    if (best) return done();
  }
  for (const h of hyps) go(h, 0);
  // italics overlap when cut straight down, so when nothing reads well, stand the letters up first
  const near = tried.slice().sort((a, b) => a.cost - b.cost).slice(0, 6).map((t) => t.name);
  if (lean && !vertical && !cjk && (!best || best.cost > 0.24)) for (const s of [0.2, -0.2, 0.32]) for (const h of hyps) if (near.includes(h.name)) go(shearField(h, s), 0.03);
  return done();
  function done() {
    if (plain && !cjk && best?.cost > 0.12) for (const words of otherCases(text)) for (const [hyp, lay, extra] of laid) judge(hyp, lay, extra + 0.04, words);
    return best && { ...best, tried: tried.sort((a, b) => a.cost - b.cost), shear: best.hyp.shear || 0, room: best.hyp.room || 0 };
  }
}

/** How a found shape compares: its distance from the character typed, and the nearest other character. */
export function judgeShape(m, ch) {
  const own = shapeCost(m, ch, m.rel); let other = 9, as = '';
  for (const c of UPPER + DIGITS + LOWER + '!?&') { if (c === ch) continue; const q = shapeCost(m, c, m.rel); if (q < other) { other = q; as = c; } }
  return { own, other, as };
}
