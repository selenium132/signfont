// The alphabet of a font, in its true shapes. A mark under each letter tells where it came from:
// a solid bar = on the sign, a broken bar = built from parts of those, no bar = drawn with a matching pen.
const NS = 'http://www.w3.org/2000/svg';
export const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); e.append(...kids.filter((k) => k != null)); return e; };
const glyph = ([adv, d]) => { const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', `-20 -820 ${adv + 40} 1080`); s.setAttribute('class', 'g'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.append(p); return s; };
const MARK = { sign: 'on-sign', parts: 'from-parts', pen: 'by-pen' };

/** glyphs: { ch: [advance, path] }; how: { sign:'..', parts:'..', pen:'..' } */
export function alphabet(glyphs, how) {
  const box = el('div', { className: 'alphabet' }), of = (c) => (how.sign.includes(c) ? 'sign' : how.parts.includes(c) ? 'parts' : 'pen'), n = (k) => [...how[k]].length, key = el('ul', { className: 'key' });
  for (const [k, say] of [['sign', 'on the sign'], ['parts', 'built from those letters'], ['pen', 'unmarked, drawn with a matching pen']]) if (n(k)) key.append(el('li', {}, k === 'pen' ? null : el('i', { className: MARK[k] }), `${n(k)} ${say}`));
  const all = Object.keys(glyphs), rows = [all.filter((c) => /[A-Z]/.test(c)).sort(), all.filter((c) => /[a-z]/.test(c)).sort(), all.filter((c) => /[0-9]/.test(c)).sort(), all.filter((c) => !/[A-Za-z0-9]/.test(c))];
  if (!rows[1].length) key.append(el('li', { textContent: 'Capitals only. Small letters type as capitals.' }));
  box.append(key);
  for (const r of rows) if (r.length) { const p = el('p', { className: 'row' }); p.setAttribute('role', 'img'); p.setAttribute('aria-label', r.join(' ')); for (const c of r) p.append(el('span', { className: `cell ${MARK[of(c)]}` }, glyph(glyphs[c]))); box.append(p); }
  return box;
}
