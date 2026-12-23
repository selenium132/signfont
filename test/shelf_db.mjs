// Who can read, write and flood the shelf. The real migrations in a real Postgres (PGlite), asked as anon and as signed-in people.   node test/shelf_db.mjs
import fs from 'node:fs'; import { database, as } from '../tools/local_backend.mjs';
const ttf = fs.readFileSync(new URL('../public/signs/rooms.ttf', import.meta.url)).toString('base64'), jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(3000, 7)]).toString('base64'), how = JSON.stringify({ sign: 'ROMS', parts: 'P', pen: 'A' });
let bad = 0, n = 0; const ok = (what, yes, got = '') => { n++; if (!yes) bad++; console.log(`${yes ? 'ok  ' : 'FAIL'} ${what}${yes ? '' : `  got: ${JSON.stringify(got)}`}`); }, no = async (p) => p.then((r) => `went through: ${JSON.stringify(r)}`, (e) => e.message);
const fresh = async () => { const db = await database(); for (const u of ['ann', 'bob', 'cat', 'boss']) await db.query('insert into auth."user" (id, email) values ($1, $2)', [u, `${u}@x`]); await db.query(`insert into public.admins values ('boss')`); return db; };
const add = (db, who, o = {}) => { const r = { shop: '', town: '', words: 'OPEN', letters: how, ttf, picture: jpg, ...o }, k = Object.keys(r); return as(db, who, `insert into public.shelf (${k}) values (${k.map((_, i) => `$${i + 1}`)}) returning id`, Object.values(r)).then((q) => q[0].id); };
const page = async (db, who, id) => (await as(db, who, 'select public.shelf_page($1) p', [id]))[0].p, state = async (db, id) => (await db.query('select state from public.shelf where id = $1', [id])).rows[0]?.state, list = (db, who) => as(db, who, 'select id from public.shelf'), rpc = (db, who, f, ...a) => as(db, who, `select public.${f}(${a.map((_, i) => `$${i + 1}`)})`, a);

async function reading() {
  const db = await fresh(), id = await add(db, 'ann', { shop: 'Ann’s Shoes' });
  ok('a new page is a draft', (await state(db, id)) === 'draft');
  for (const who of ['bob', null]) { ok(`${who || 'a stranger'} cannot list the draft`, !(await list(db, who)).length); ok(`${who || 'a stranger'} cannot open the draft by its link`, !(await page(db, who, id))); }
  ok('its owner can', (await page(db, 'ann', id))?.mine === true && (await list(db, 'ann')).length === 1);
  let e = await no(rpc(db, 'bob', 'shelf_publish', id, true)); ok('bob cannot publish it', /not_yours/.test(e), e);
  ok('bob cannot delete it', !(await as(db, 'bob', 'delete from public.shelf where id = $1 returning id', [id])).length && (await state(db, id)) === 'draft');
  e = await no(as(db, 'ann', `update public.shelf set state = 'listed' where id = $1`, [id])); ok('the owner cannot list it alone', /permission denied/.test(e), e);
  e = await no(as(db, 'ann', `insert into public.shelf (words, letters, ttf, state) values ('A', $1, $2, 'listed')`, [how, ttf])); ok('nor insert it as listed', /permission denied/.test(e), e);
  e = await no(as(db, 'ann', `insert into public.shelf (words, letters, ttf, owner_id) values ('A', $1, $2, 'bob')`, [how, ttf])); ok('nor in someone else’s name', /permission denied/.test(e), e);
  e = await no(as(db, null, `insert into public.shelf (words, letters, ttf) values ('A', $1, $2)`, [how, ttf])); ok('a stranger cannot insert', /permission denied/.test(e), e);
  e = await no(as(db, 'bob', 'select owner_id from public.shelf')); ok('nobody can read whose a page is', /permission denied/.test(e), e);
  e = await no(rpc(db, 'ann', 'shelf_publish', id, false)); ok('publishing needs the rights box', /rights_needed/.test(e), e);
  await rpc(db, 'ann', 'shelf_publish', id, true); ok('published: the link opens for a stranger', (await page(db, null, id))?.shop === 'Ann’s Shoes'); ok('and does not say who owns it', !JSON.stringify(await page(db, null, id)).includes('ann"'));
  ok('but it is in no list until checked', !(await list(db, null)).length && !(await list(db, 'bob')).length);
  for (const [f, ...a] of [['shelf_queue'], ['shelf_decide', id, 'listed']]) { e = await no(rpc(db, 'bob', f, ...a)); ok(`bob cannot call ${f}`, /not_admin/.test(e), e); e = await no(rpc(db, null, f, ...a)); ok(`a stranger cannot call ${f}`, /permission denied/.test(e), e); }
  for (const t of ['public.reports', 'private.blocked', 'private.counts']) { e = await no(as(db, 'bob', `select * from ${t}`)); ok(`bob cannot read ${t}`, /permission denied/.test(e), e); }
  await rpc(db, 'boss', 'shelf_decide', id, 'listed'); ok('checked: now everyone sees it in the list', (await list(db, null)).length === 1);
  await rpc(db, null, 'shelf_report', id, 'mine', 'my painting'); ok('a report does not take a checked page down', (await state(db, id)) === 'listed'); ok('it goes back to the checker', (await rpc(db, 'boss', 'shelf_queue'))[0].shelf_queue[0].reports[0].note === 'my painting');
  await rpc(db, 'boss', 'shelf_decide', id, 'refused'); ok('refused: gone for a stranger', !(await page(db, null, id)) && !(await list(db, null)).length);
  const two = await add(db, 'ann'); await rpc(db, 'ann', 'shelf_publish', two, true); await rpc(db, null, 'shelf_report', two, 'rude', 'a\u202Eb'); let q = await page(db, null, two);
  ok('one report does not close a page nobody has checked', (await state(db, two)) === 'open' && !!q); ok('its picture is covered for others', q.picture === null && q.covered === true && q.reported === null); q = await page(db, 'ann', two); ok('the owner still sees it, and that there was a report', !!q.picture && q.reported === true);
  ok('it is first in the checker’s queue', (await rpc(db, 'boss', 'shelf_queue'))[0].shelf_queue[0].id === two); for (let k = 0; k < 14; k++) await rpc(db, null, 'shelf_report', two, 'other', ''); ok('one page keeps ten reports and uses no more of the day’s', (await db.query('select count(*)::int n from public.reports where shelf_id = $1', [two])).rows[0].n === 10 && (await db.query(`select n from private.counts where who = 'report'`)).rows[0].n <= 12);
  await rpc(db, 'boss', 'shelf_decide', two, 'listed'); ok('passed: the picture is back', !!(await page(db, null, two)).picture); await db.query(`update public.shelf set state = 'open' where id = $1`, [two]); await rpc(db, null, 'shelf_report', two, 'rude', ''); ok('a picture a person has passed is not covered again', !!(await page(db, null, two)).picture);
  const posing = await add(db, 'ann', { shop: 'Signfont\u200B support' }); await rpc(db, 'ann', 'shelf_publish', posing, true); ok('a shop named like the site waits for a person, without its unseen characters', (await state(db, posing)) === 'held' && (await db.query('select shop from public.shelf where id = $1', [posing])).rows[0].shop === 'Signfont support'); await as(db, 'ann', 'delete from public.shelf where id = $1', [posing]);
  await as(db, 'ann', 'delete from public.shelf where id = $1', [two]); ok('the owner deletes: page and reports are gone', !(await state(db, two)) && !(await db.query('select 1 from public.reports where shelf_id = $1', [two])).rows.length);
  await as(db, 'ann', 'delete from public.shelf where id = $1', [id]); ok('the store is empty again', +(await db.query('select bytes from private.tally')).rows[0].bytes === 0);
}
async function limits() {
  const db = await fresh(); let e;
  for (const [what, o, re] of [['a font over 120 KB', { ttf: 'AAEAAA' + 'A'.repeat(160002) }, /check|bad_font/], ['a file that is not a font', { ttf: Buffer.from('<script>alert(1)</script>').toString('base64') }, /check|bad_font/], ['a font that is not base64', { ttf: 'AAEAAA<b>' }, /bad_file/], ['a picture over 210 KB', { picture: '/9j/' + 'A'.repeat(280000) }, /check/], ['a picture that is not a JPEG', { picture: Buffer.from('<svg/>').toString('base64') }, /check/], ['61 characters of shop', { shop: 'x'.repeat(61) }, /check/], ['no words', { words: '' }, /check|null/]]) { e = await no(add(db, 'cat', o)); ok(`refused: ${what}`, re.test(e), e); }
  ok('refusals do not use up the day', !(await db.query(`select 1 from private.counts`)).rows.length);
  for (let i = 0; i < 6; i++) await add(db, 'ann'); e = await no(add(db, 'ann')); ok('the seventh page in a day is refused', /limit_day/.test(e), e);
  await db.query(`update private.counts set n = 0`); for (let i = 0; i < 6; i++) await add(db, 'ann'); await db.query(`update private.counts set n = 0`); e = await no(add(db, 'ann')); ok('the thirteenth page of one person is refused', /limit_own/.test(e), e);
  await db.query(`update private.counts set n = 150 where who = '*'`); e = await no(add(db, 'bob')); ok('150 a day for the whole site', /limit_site/.test(e), e);
  await db.query(`update private.counts set n = 0`); await db.query('update private.tally set bytes = 599999000'); e = await no(add(db, 'bob')); ok('stops before the free gigabyte is full', /limit_full/.test(e), e);
}
async function words() {
  const db = await fresh(), scr = async (t) => (await db.query('select private.screen($1) s', [t])).rows[0].s;
  // spelled from character codes so that this file does not print them either
  const w = (s) => Buffer.from(s, 'base64').toString(), F = w('ZnVjaw=='), W = w('d2hvcmU='), J = w('44Gh44KT44GT');
  for (const [t, want] of [[F, 2], [`${F[0].toUpperCase()}${F.slice(1)} OFF`, 2], [W.replace('o', '0'), 2], [[...F].join(' '), 1], [[...F].join('.'), 1], [`the${W}house`, 1], [`${J}屋`, 1],
    ['Open late', 0], ['Scunthorpe Ironmongers', 0], ['Spice Hospice', 0], ['Grape & Grain', 0], ['Essex Shoes', 0], ['コーヒー 山田屋', 0], ['Dick’s Tyres', 1], ['FRESH FISH 24', 0], ['A B C Shoes', 0], ['', 0]]) { const got = await scr(t); ok(`words: ${want === 0 ? `"${t}"` : want === 2 ? 'a slur or curse' : 'a doubtful one'} -> ${['fine', 'held', 'refused'][want]}`, got === want, got); }
  const e = await no(add(db, 'ann', { shop: F })); ok('a refused word stops the page', /words_refused/.test(e), e);
  const id = await add(db, 'ann', { shop: 'Dick’s Tyres' }); await rpc(db, 'ann', 'shelf_publish', id, true); ok('a doubtful name waits for a person, link closed', (await state(db, id)) === 'held' && !(await page(db, null, id)));
}
await Promise.all([reading(), limits(), words()]); console.log(`${n - bad}/${n}`); process.exit(bad ? 1 : 0);
