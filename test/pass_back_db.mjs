// A letter passed back: who may send it, who may take it, what the database refuses, and whether the font it makes is sound.
//   node test/pass_back_db.mjs
import fs from 'node:fs';
import { database, as } from '../tools/local_backend.mjs';
import { openFont } from '../src/ui/glyph.js'; import { fontWith, byHand } from '../src/ui/fontwith.js';
const signs = new URL('../public/signs/', import.meta.url), file = (n) => fs.readFileSync(new URL(`${n}.ttf`, signs)), rooms = file('rooms');
const HOW = { sign: 'MOSR', parts: '0CDUQGJIHPB', pen: '123456789AEFKLNTVWXYZ' };
const NINE = { adv: 400, loops: [[60, 0, 1, 60, 700, 1, 340, 700, 1, 340, 0, 1], [120, 400, 1, 280, 400, 1, 280, 600, 1, 120, 600, 1]] };
const ROSA = 'rosa-rosa-rosa-rosa', SAM = 'samsamsamsamsamsam';
let bad = 0, n = 0;
const ok = (what, yes, got = '') => { n++; if (!yes) bad++; console.log(`${yes ? 'ok  ' : 'FAIL'} ${what}${yes ? '' : `  got: ${JSON.stringify(got)}`}`); };
const no = (p) => p.then((r) => `went through: ${JSON.stringify(r)}`, (e) => e.message);
const refused = async (what, p, re) => { const e = await no(p); ok(what, re.test(e), e); };

const db = await database();
for (const u of ['ann', 'bob', 'boss']) await db.query('insert into auth."user" (id, email) values ($1, $2)', [u, `${u}@x`]);
await db.query(`insert into public.admins values ('boss')`);
const rpc = async (who, f, ...a) => (await as(db, who, `select public.${f}(${a.map((_, i) => `$${i + 1}`)}) r`, a))[0].r;
const add = async (who, ttf = rooms, letters = HOW) => (await as(db, who, `insert into public.shelf (words, letters, ttf) values ('OPEN 9 TO 5', $1, $2) returning id`, [JSON.stringify(letters), ttf.toString('base64')]))[0].id;
const send = (id, key, o = {}) => { const v = { who: null, sender: ROSA, name: 'Rosa', char: '9', glyph: NINE, ...o }; return rpc(v.who, 'fix_send', id, key, v.sender, v.name, v.char, JSON.stringify(v.glyph)); };
const row = async (id) => (await db.query('select * from public.shelf where id = $1', [id])).rows[0];
const rest = () => db.query('update private.counts set n = 0');

// ---- who
const id = await add('ann'), other = await add('bob'), keyOf = async (x, n = 1) => (await db.query('select key from public.links where shelf_id = $1 and n = $2', [x, n])).rows[0].key, key = (await rpc('ann', 'shelf_page', id)).links[0].key;
ok('the owner is given the key', /^[0-9a-f]{32}$/.test(key), key);
await refused('a draft takes no letters, even with the key', send(id, key), /no_key/);
await rpc('ann', 'shelf_publish', id, true); await rpc('bob', 'shelf_publish', other, true);
let p = await rpc(null, 'shelf_page', id);
ok('a stranger with the plain link sees the page, no key, no redrawing', p && p.links === null && p.redraw === false, p?.links);
ok('with the key, redrawing is offered', (await rpc(null, 'shelf_page', id, key)).redraw === true);
await refused('without the key nothing can be sent', send(id, ''), /no_key/);
await refused('nor with a null key', send(id, null), /no_key/);
await refused('nor with another page’s key', send(id, await keyOf(other)), /no_key/);
await rpc('boss', 'shelf_decide', id, 'listed', 1);
await refused('a listed page does not give its key away', as(db, null, 'select key from public.links'), /permission denied/);
await refused('nor to someone signed in', as(db, 'bob', 'select key from public.links'), /permission denied/);
const fix = await send(id, key);
ok('the painter sends a 9 without an account', Number(fix) > 0, fix);
await refused('a stranger cannot read letters waiting', as(db, null, 'select id from public.fixes'), /permission denied/);
ok('another owner reads none', !(await as(db, 'bob', 'select id from public.fixes')).length);
ok('the owner reads it, with the name given', (await as(db, 'ann', 'select char, name from public.fixes'))[0]?.name === 'Rosa');
await refused('not who sent it', as(db, 'ann', 'select sender from public.fixes'), /permission denied/);
for (const who of [null, 'ann']) {
  await refused(`${who || 'a stranger'} cannot write a letter past the function`, as(db, who, `insert into public.fixes (shelf_id, char, name, sender, base) values ($1, '9', 'x', 'x', 1)`, [id]), /permission denied/);
  await refused(`${who || 'a stranger'} cannot write a version`, as(db, who, `insert into public.versions (shelf_id, n, ttf, letters) values ($1, 9, 'x', '{}')`, [id]), /permission denied/);
  await refused(`${who || 'a stranger'} cannot change the font`, as(db, who, `update public.shelf set ttf = 'x' where id = $1`, [id]), /permission denied/);
}
await refused('a stranger cannot take it', rpc(null, 'fix_take', id, fix, 1), /permission denied/);
await refused('another owner cannot take it', rpc('bob', 'fix_take', id, fix, 1), /not_yours/);
await refused('nor pull it onto their own page', rpc('bob', 'fix_take', other, fix, 1), /not_waiting/);
await refused('nor leave it', rpc('bob', 'fix_leave', id, fix), /not_waiting/);
await refused('the checker is not the owner', rpc('boss', 'fix_take', id, fix, 1), /not_yours/);
await refused('nobody calls the font writer directly', as(db, 'ann', `select private.font_with('\\x00', '9', '{}', 2)`), /permission denied/);

// ---- taking it
ok('the painter sees it is waiting', (await rpc(null, 'shelf_pulse', id, ROSA)).sent[0]?.state === 'waiting');
ok('someone else does not', !(await rpc(null, 'shelf_pulse', id, SAM)).sent.length && (await rpc(null, 'shelf_pulse', id)).waiting === null);
ok('the owner does', (await rpc('ann', 'shelf_pulse', id)).waiting.length === 1);
ok('taken: version 2', (await rpc('ann', 'fix_take', id, fix, 1)) === 2);
p = await rpc(null, 'shelf_page', id);
const made = Buffer.from(p.ttf, 'base64'), was = openFont(rooms), now = openFont(made), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
ok('the same link gives the new font', p.version === 2 && !made.equals(rooms));
ok('its 9 is the one drawn', now.shape('9').adv === 400 && now.shape('9').loops.length === 2 && same(now.shape('9').loops[0], NINE.loops[0]), now.shape('9'));
ok('every other letter is as it was', [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ012345678.,!?'].every((c) => same(was.shape(c), now.shape(c))));
ok('and so is the space between letters', was.kern('T', 'A') === now.kern('T', 'A') && [...'AVLT'].every((a) => [...'AVOTY'].every((b) => was.kern(a, b) === now.kern(a, b))));
ok('the page says who drew it', p.letters.hand['9'] === 'Rosa' && !p.letters.pen.includes('9') && p.history[0].name === 'Rosa');
ok('no address and no sender in what the page is given', !/sender|@x|owner/.test(JSON.stringify({ ...p, ttf: '' })));
ok('a listed page leaves the list until it is checked again', p.state === 'open' && !(await as(db, null, 'select id from public.shelf')).length);
await refused('the checker cannot list a version they did not see', rpc('boss', 'shelf_decide', id, 'listed', 1), /moved_on/);
await refused('it cannot be taken twice', rpc('ann', 'fix_take', id, fix, 2), /not_waiting/);

// ---- two people at the same letter, two windows of the same owner
const a = await send(id, key), b = await send(id, key, { sender: SAM, name: 'Sam', glyph: { ...NINE, adv: 500 } });
ok('two painters may both send a 9', (await as(db, 'ann', `select id from public.fixes where state = 'waiting'`)).length === 2);
const both = await Promise.allSettled([rpc('ann', 'fix_take', id, a, 2), rpc('ann', 'fix_take', id, b, 2)]);
ok('taken from two windows at once: one goes in, the other is told to look again', both.filter((r) => r.status === 'fulfilled').length === 1 && /moved_on/.test(both.find((r) => r.status === 'rejected')?.reason.message), both.map((r) => r.reason?.message));
ok('the other is still waiting', (await as(db, 'ann', `select id from public.fixes where state = 'waiting'`)).length === 1);
await rpc('ann', 'fix_leave', id, b); ok('left: the painter is told', (await rpc(null, 'shelf_pulse', id, SAM)).sent.at(-1).state === 'left');
ok('and the outline is not kept', (await db.query('select glyph from public.fixes where id = $1', [b])).rows[0].glyph === null);
const c1 = await send(id, key), c2 = await send(id, key); ok('a second try replaces the first', (await as(db, 'ann', `select id from public.fixes where state = 'waiting'`)).map((r) => String(r.id)).join() === String(c2), [c1, c2]);

// ---- going back
await refused('another owner cannot go back for you', rpc('bob', 'version_use', id, 1, 3), /not_yours/);
await rpc('ann', 'version_use', id, 1, 3); ok('back to version 1: the first font, byte for byte', Buffer.from((await rpc(null, 'shelf_page', id)).ttf, 'base64').equals(rooms));
ok('the next one taken is version 4, not a second 2', (await rpc('ann', 'fix_take', id, c2, 1)) === 4);
ok('another owner reads no versions', !(await as(db, 'bob', 'select n from public.versions')).length && (await as(db, 'ann', 'select n from public.versions')).length === 4);
await refused('a stranger neither', as(db, null, 'select n from public.versions'), /permission denied/);
await refused('there is no version 9', rpc('ann', 'version_use', id, 9, 4), /not_there/);

// ---- broken outlines
const shapes = { 'no outline': {}, 'a null': null, 'half a unit': { ...NINE, loops: [[60.5, 0, 1, 60, 700, 1, 340, 700, 1]] }, 'text for a number': { ...NINE, loops: [['x', 0, 1, 60, 700, 1, 340, 700, 1]] }, 'two points': { ...NINE, loops: [[0, 0, 1, 9, 9, 1]] }, 'a point outside the line': { ...NINE, loops: [[60, 0, 1, 60, 5000, 1, 340, 700, 1]] },
  'no ink': { ...NINE, loops: [[60, 0, 1, 61, 1, 1, 62, 2, 1]] }, 'inside out': { ...NINE, loops: [[340, 0, 1, 340, 700, 1, 60, 700, 1, 60, 0, 1]] }, '401 points': { ...NINE, loops: [Array.from({ length: 401 }, (_, i) => [i, i % 2 ? 700 : 0, 1]).flat()] }, 'thirteen loops': { ...NINE, loops: Array(13).fill(NINE.loops[0]) }, 'no width': { loops: NINE.loops }, 'a width of 9000': { ...NINE, adv: 9000 }, 'a flag of 7': { ...NINE, loops: [[60, 0, 7, 60, 700, 1, 340, 700, 1]] } };
for (const [what, glyph] of Object.entries(shapes)) await refused(`outline refused: ${what}`, send(id, key, { glyph }), /bad_shape/);
await refused('a letter the font does not have', send(id, key, { char: 'é' }), /no_letter/);
await refused('two letters at once', send(id, key, { char: '96' }), /no_letter/);
await refused('no name', send(id, key, { name: '  ' }), /name_needed/);
await refused('an email address for a name', send(id, key, { name: 'rosa@signs.test' }), /name_needed/);
await refused('a slur for a name', send(id, key, { name: Buffer.from('ZnVjaw==', 'base64').toString() }), /name_refused/);

for (const [t, want] of [['Ro\u202Esa', 'Rosa'], ['R\u200Bo\u2066sa\u00AD', 'Rosa'], ['Rosa\n\t Bell', 'Rosa Bell'], ['José', 'José'], ['ローザ', 'ローザ'], ['Роза', 'Роза'], ['Rosa Stafford', 'Rosa Stafford']]) { const f = await send(id, key, { name: t }), got = (await db.query('select name from public.fixes where id = $1', [f])).rows[0].name; ok(`a name is kept without what cannot be seen: ${JSON.stringify(t).replace(/[\u200b\u202e\u2066\u00ad]/g, '·')}`, got === want, got); await rest(); }
for (const t of ['Signfont staff', 'S1gnf0nt', 'Sign\u200Bfont', 'Ѕignfont', 'support', 'Rоsa', 'Admin']) await refused(`a name that poses as the site or mixes alphabets: ${t.replace('\u200B', '·')}`, send(id, key, { name: t }), /name_poses/);
await refused('nothing but unseen characters', send(id, key, { name: '\u200B\u202E' }), /name_needed/);

// ---- broken fonts
const sum = (f) => { let s = 0; for (let i = 0; i < f.length; i += 4) s = (s + f.readUInt32BE(i)) >>> 0; return s; };
const seal = (f) => { let head = 0; for (let i = 0; i < f.readUInt16BE(4); i++) { const o = 12 + 16 * i, at = f.readUInt32BE(o + 8), len = (f.readUInt32BE(o + 12) + 3) & ~3; if (f.toString('latin1', o, o + 4) === 'head') { head = at; f.writeUInt32BE(0, at + 8); } f.writeUInt32BE(sum(f.subarray(at, at + len)), o + 4); } f.writeUInt32BE((0xb1b0afba - sum(f)) >>> 0, head + 8); return f; };
const table = (f, tag) => { for (let i = 0; i < f.readUInt16BE(4); i++) if (f.toString('latin1', 12 + 16 * i, 16 + 16 * i) === tag) return f.readUInt32BE(20 + 16 * i); };
const hurt = (how, fix = true) => { const f = Buffer.from(rooms); how(f); return fix ? seal(f) : f; };
ok('the test’s own sealing changes nothing in a sound font', hurt(() => {}).equals(rooms));
const fonts = { 'one byte changed': hurt((f) => { f[table(f, 'glyf') + 40] ^= 1; }, false), 'cut short': rooms.subarray(0, rooms.length - 400), 'bytes added after the end': Buffer.concat([rooms, Buffer.alloc(8)]), 'a letter that starts past the end': hurt((f) => f.writeUInt32BE(0xffffff, table(f, 'loca') + 8)), 'letters out of order': hurt((f) => f.writeUInt32BE(4, table(f, 'loca') + 12)), 'a letter with too many points': hurt((f) => f.writeUInt16BE(900, table(f, 'glyf') + 10)), 'a letter made of other letters': hurt((f) => f.writeInt16BE(-1, table(f, 'glyf'))), 'a table named fpgm': hurt((f) => f.write('fpgm', 12, 'latin1')), 'more letters than it has': hurt((f) => f.writeUInt16BE(300, table(f, 'maxp') + 4)) };
for (const [what, f] of Object.entries(fonts)) await refused(`font refused: ${what}`, add('bob', f), /bad_font/);
await rest();
for (const name of fs.readdirSync(signs).filter((f) => f.endsWith('.ttf')).map((f) => f.slice(0, -4))) {
  const f = file(name), before = openFont(f), put = (await db.query('select private.font_with($1, $2, $3, 2) f', [f, '9', JSON.stringify(before.shape('9'))])).rows[0].f, after = openFont(put);
  ok(`${name}: its own 9 put back gives the same letters`, [...'9ATO5'].every((c) => same(before.shape(c).loops, after.shape(c).loops) && before.shape(c).adv === after.shape(c).adv) && Math.abs(put.length - f.length) < 5, [put.length, f.length]);
}
const forged = await add('bob', rooms, { ...HOW, hand: { 9: 'Someone' }, board: 'url(x)', extra: 'y' }); ok('a page cannot be put up with made-up names or fields', Object.keys((await row(forged)).letters).sort().join() === 'parts,pen,sign', (await row(forged)).letters);

// ---- the sample: anyone may work it, nothing stays
const everything = async () => JSON.stringify([await db.query('select letters, ttf from private.sample'), await db.query('select id, md5(ttf), letters, version, state from public.shelf order by id'), await db.query('select count(*) from public.fixes'), await db.query('select count(*) from public.versions'), await db.query('select bytes from private.tally')].map((q) => q.rows));
const was0 = await everything(), sample = JSON.parse(fs.readFileSync(new URL('../src/ui/sample.json', import.meta.url))), try_ = (o = {}, who = null) => rpc(who, 'sample_take', JSON.stringify([{ char: '9', name: 'Rosa', glyph: NINE, ...o }])), tried = await try_();
const base0 = openFont(Buffer.from(sample.ttf, 'base64')), next = openFont(Buffer.from(tried.ttf, 'base64'));
ok('sample: a stranger gets version 2 with their 9 in it', tried.version === 2 && same(next.shape('9').loops[0], NINE.loops[0]) && tried.letters.hand['9'] === 'Rosa', tried.version);
ok('sample: every other letter is as it was', [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ012345678'].every((c) => same(base0.shape(c), next.shape(c))));
ok('sample: the font made passes the same check as a stored one', (await no(db.query(`select private.font_check(decode($1, 'base64'))`, [tried.ttf]))).startsWith('went through'));
const twice = await rpc('bob', 'sample_take', JSON.stringify([{ char: '9', name: 'Rosa', glyph: NINE }, { char: '5', name: 'Sam', glyph: NINE }])); ok('sample: a second letter makes version 3', twice.version === 3 && twice.letters.hand['5'] === 'Sam' && twice.letters.hand['9'] === 'Rosa');
await refused('sample: a broken outline', try_({ glyph: shapes['401 points'] }), /bad_shape/); await refused('sample: a letter it does not have', try_({ char: 'é' }), /no_letter/); await refused('sample: no letter at all', try_({ char: null }), /no_letter/); await refused('sample: an address for a name', try_({ name: 'a@b.c' }), /name_needed/);
await refused('sample: seven letters', rpc(null, 'sample_take', JSON.stringify(Array(7).fill({ char: '9', name: 'Rosa', glyph: NINE }))), /limit_sample_letters/); await refused('sample: not a list', rpc(null, 'sample_take', '{}'), /bad_shape/);
for (const who of [null, 'ann']) { await refused(`sample: ${who || 'a stranger'} cannot read its table`, as(db, who, 'select * from private.sample'), /permission denied/); await refused(`sample: ${who || 'a stranger'} cannot write to it`, as(db, who, `update private.sample set letters = '{}'`), /permission denied/); }
ok('sample: nothing was kept, the next visitor gets the first font', (await everything()) === was0);
ok('sample: the page carries the same font as the database', same((await db.query('select letters, ttf from private.sample')).rows[0].ttf, sample.ttf) && Object.keys(sample.letters).every((k) => sample.letters[k] === tried.letters[k] || 'signpartspen'.includes(k)));
{ // the browser's twin of the font writer: used when the database is busy, so it must give the same bytes
  const drawn = [{ char: 'F', name: 'Rosa', glyph: NINE }, { char: '9', name: 'Sam', glyph: { ...NINE, adv: 1200 } }, { char: 'O', name: 'Rosa', glyph: base0.shape('Q') }, { char: 'F', name: 'Sam', glyph: { adv: base0.shape('R').adv, loops: base0.shape('R').loops } }], by = await rpc(null, 'sample_take', JSON.stringify(drawn));
  let f = new Uint8Array(Buffer.from(sample.ttf, 'base64')), l = sample.letters; drawn.forEach((x, i) => { f = fontWith(f, x.char, x.glyph, i + 2); l = byHand(l, x.char, x.name); }); const sorted = (o) => JSON.stringify(o, [...new Set([...Object.keys(o), ...Object.keys(o.hand)])].sort());
  ok('sample: made in the browser instead, it is the same font byte for byte', Buffer.from(f).equals(Buffer.from(by.ttf, 'base64'))); ok('sample: and the same record of who drew what', sorted(l) === sorted(by.letters), [l, by.letters]);
  for (const name of ['rooms', 'soup', 'payer']) { const g = file(name), at = openFont(g).shape('O'), db_ = (await db.query('select private.font_with($1, $2, $3, 107) f', [g, '9', JSON.stringify(at)])).rows[0].f; ok(`${name}: browser and database write the same bytes`, Buffer.from(fontWith(new Uint8Array(g), '9', at, 107)).equals(Buffer.from(db_))); }
  for (const [what, glyph] of Object.entries(shapes)) { let e = 'went through'; try { fontWith(new Uint8Array(rooms), '9', glyph, 2); } catch (x) { e = x.message; } ok(`browser refuses too: ${what}`, e === 'bad_shape', e); }
}
await db.query(`update private.sample set n = 118, minute = date_trunc('minute', now())`); await refused('sample: 120 letters a minute for everybody', rpc(null, 'sample_take', JSON.stringify(Array(3).fill({ char: '9', name: 'Rosa', glyph: NINE }))), /limit_sample/);
await db.query(`update private.sample set n = 120, minute = date_trunc('minute', now()) - interval '1 minute'`); ok('sample: the next minute it is open again', (await try_()).version === 2); ok('sample: no count for the day is kept', !(await db.query(`select 1 from private.counts where who like 'sample%'`)).rows.length);
const t0 = performance.now(); await try_(); ok('sample: made in under a second', performance.now() - t0 < 1000, performance.now() - t0); console.log(`     (${Math.round(performance.now() - t0)} ms)`);

// ---- limits
await rest(); await db.query('delete from public.fixes'); const okey = await keyOf(other), chars = [...HOW.pen];
for (let i = 0; i < 6; i++) await send(other, okey, { char: chars[i] });
await refused('a seventh letter waiting from one link', send(other, okey, { char: 'Z' }), /limit_waiting/);
ok('the owner adds a link for a second painter', (await rpc('bob', 'link_add', other)) === 2); await refused('nobody else can', rpc('ann', 'link_add', other), /not_yours/); await refused('nor a stranger', rpc(null, 'link_add', other), /permission denied/);
ok('one link filled does not stop the other', Number(await send(other, await keyOf(other, 2), { char: 'Z', sender: SAM })) > 0); ok('the owner sees which link a letter came by', (await as(db, 'bob', `select link from public.fixes where char = 'Z'`))[0].link === 2); await refused('not the key itself', as(db, 'bob', 'select via from public.fixes'), /permission denied/);
await rpc('bob', 'key_new', other, 1); await refused('the filled link is changed: its holder is out', send(other, okey, { char: '1' }), /no_key/); ok('the other painter is not', Number(await send(other, await keyOf(other, 2), { char: 'Y', sender: SAM })) > 0); ok('and the new link has room', Number(await send(other, await keyOf(other), { char: '1', sender: ROSA })) > 0);
await rpc('bob', 'link_add', other); await rpc('bob', 'link_add', other); await refused('four links at most', rpc('bob', 'link_add', other), /limit_links/);
await rest(); await db.query('delete from public.fixes'); const k1 = await keyOf(other); for (let i = 0; i < 12; i++) await send(other, k1);
await refused('the thirteenth letter in a day by one link', send(other, k1), /limit_fixes/); ok('the other link still sends', Number(await send(other, await keyOf(other, 2))) > 0);
await rest(); await db.query(`update private.counts set n = 2000 where who = 'fix *'`); await refused('2000 a day for the whole site', send(other, k1), /limit_site/);
await rest(); let v = (await row(id)).version; for (let i = 0; i < 25; i++) v = await rpc('ann', 'fix_take', id, await (async () => { if (i % 10 === 0) await rest(); return send(id, key); })(), v);
const kept = (await db.query('select n from public.versions where shelf_id = $1 order by n', [id])).rows.map((r) => r.n); ok('the first version and the last twenty are kept', kept.length === 21 && kept[0] === 1 && kept.at(-1) === v, kept);
await db.query(`update private.counts set n = 40 where who like 'take %'`); await refused('the forty-first change in a day', rpc('ann', 'version_use', id, 1, v), /limit_takes/);
const weighed = async () => { const q = (await db.query(`select (select bytes from private.tally) t, (select coalesce(sum(octet_length(ttf) + coalesce(octet_length(picture), 0)), 0) from public.shelf) + (select coalesce(sum(octet_length(ttf)), 0) from public.versions) s`)).rows[0]; return [+q.t, +q.s]; };
let w = await weighed(); ok('every version is counted against the space', w[0] === w[1], w);
await rest(); const last = await send(id, key); await db.query('update private.tally set bytes = 599999000'); await refused('no new version once the space is full', rpc('ann', 'fix_take', id, last, v), /limit_full/); await db.query('update private.tally set bytes = $1', [w[1]]);
ok('and a refused one leaves nothing behind', (await row(id)).version === v && (await rpc('ann', 'shelf_pulse', id)).waiting.length === 1);

// ---- the key and the end
await refused('another owner cannot change your key', rpc('bob', 'key_new', id), /not_yours/);
const fresh = await rpc('ann', 'key_new', id); await refused('after a new key the old link sends nothing', send(id, key), /no_key/); ok('it still opens the page', !!(await rpc(null, 'shelf_page', id, key)) && Number(await send(id, fresh)) > 0);
await rpc('boss', 'shelf_decide', id, 'refused'); await refused('a refused page changes no more', rpc('ann', 'version_use', id, 1, v), /not_yours/);
for (const x of [id, other, forged]) for (const who of ['ann', 'bob']) await as(db, who, 'delete from public.shelf where id = $1', [x]);
w = await weighed(); ok('deleted: letters, versions and their weight are gone', w[0] === 0 && !(await db.query('select 1 from public.fixes union all select 1 from public.versions')).rows.length, w);
console.log(`${n - bad}/${n}`); process.exit(bad ? 1 : 0);
