// The sample: the one font a visitor can work on from both sides without an account. Made from one line of a photograph.
//   node tools/sample.mjs        writes the migration that carries it, the same data for the page, and the picture of the sign
// It is kept as it was made. A better reader may one day build this F itself; the sample would then need another sign.
import fs from 'node:fs'; import sharp from 'sharp'; import { load } from '../test/util.mjs'; import { read, build, toTTF } from '../src/engine/index.js'; import { strip } from '../src/engine/board.js';
const at = (f) => new URL(`../${f}`, import.meta.url).pathname, WORDS = 'COFFEE';
const SIGN = { file: 'samples/grocery.jpg', text: 'GROCERY', quad: [[92, 51], [466, 51], [466, 131], [92, 131]], credit: 'Arch Cape General Store, Arch Cape, Oregon, David Wu, U.S. House of Representatives, 2006, public domain' };
const img = await load(at(SIGN.file)), scan = read(img, SIGN.quad, SIGN.text), board = strip(scan), font = build(scan), how = { sign: '', parts: '', pen: '' }; for (const g of Object.values(font.glyph)) how[g.how] += g.ch;
const hex = (q) => `#${q.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`, px = board.clean, mid = [0, 1, 2].map((k) => { const v = []; for (let i = k; i < px.length; i += 4) v.push(px[i]); return v.sort((a, b) => a - b)[v.length >> 1]; });
const letters = { ...how, board: hex(mid), ink: hex(board.ink) }, ttf = Buffer.from(toTTF(font, 'Signfont Grocery')).toString('base64');
fs.writeFileSync(at('src/ui/sample.json'), JSON.stringify({ words: WORDS, letters, ttf }));
await sharp(at(SIGN.file)).extract({ left: 78, top: 46, width: 402, height: 122 }).webp({ quality: 86 }).toFile(at('public/signs/grocery-line.webp'));
fs.writeFileSync(at('migrations/20261223120200_sample.sql'), `-- The sample: one font everybody can redraw and nobody can change. Written by tools/sample.mjs.
-- sample_take runs the same check and the same font writer as fix_take, on the font below, and only returns the result.
-- It keeps no letter, no name and nothing about who asked: only how many letters everyone together sent this minute.
-- Sign: ${SIGN.credit}.
create table private.sample (one boolean primary key default true check (one), letters jsonb not null, ttf text not null, minute timestamptz not null default now(), n int not null default 0);
alter table private.sample enable row level security;
insert into private.sample (letters, ttf) values ('${JSON.stringify(letters).replaceAll("'", "''")}',
  '${ttf}');
select private.font_check(decode(ttf, 'base64')) from private.sample;

-- letters_: every letter taken so far, [{"char", "name", "glyph"}, ...]. Always starts from the font above, never from one sent in.
-- 120 letters a minute for everybody together, about a second of work. There is no limit for a day, so nobody can use the day up.
-- A page that is refused builds the same font itself (src/ui/fontwith.js) and says so.
create function public.sample_take(letters_ jsonb) returns json language plpgsql security definer set search_path = '' set lock_timeout = '2s' as $$
declare s private.sample; f bytea; how jsonb; x jsonb; v int := 1; now_ timestamptz := date_trunc('minute', now());
begin
  if letters_ is null or jsonb_typeof(letters_) <> 'array' then raise exception 'bad_shape'; end if;
  if jsonb_array_length(letters_) not between 1 and 6 then raise exception 'limit_sample_letters'; end if;
  update private.sample set n = case when minute = now_ then n else 0 end + jsonb_array_length(letters_), minute = now_ returning * into s;
  if s.n > 120 then raise exception 'limit_sample'; end if;
  f := decode(s.ttf, 'base64'); how := s.letters;
  for x in select * from jsonb_array_elements(letters_) loop
    if private.has_letter(how, x->>'char') is not true then raise exception 'no_letter'; end if;
    v := v + 1; f := private.font_with(f, x->>'char', x->'glyph', v); how := private.by_hand(how, x->>'char', private.painter(x->>'name'));
  end loop;
  return json_build_object('version', v, 'letters', how, 'ttf', translate(encode(f, 'base64'), E'\\n', ''));
end $$;
revoke execute on function public.sample_take(jsonb) from public;
grant execute on function public.sample_take(jsonb) to anon, authenticated;
`);
console.log(WORDS, letters, `${ttf.length} characters of font`);
