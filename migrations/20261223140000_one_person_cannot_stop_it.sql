-- What one stranger with a link could still do to everybody else, and no longer can:
--   close a page with a single report, fill the shop's waiting list, or sign a letter with a name that is not what it looks like.

-- ---- names
-- Without the characters nobody can see: ones that turn the direction of the text, join or hide letters, or pile up accents.
create function private.clean(t text) returns text language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(regexp_replace(regexp_replace(normalize(t, NFKC),
    E'[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200B-\u200F\u202A-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF9-\uFFFB\U000E0000-\U000E0FFF]', '', 'g'),
    E'([\u0300-\u036F]{2})[\u0300-\u036F]+', '\1', 'g'), E'[\\s\u0001-\u001F\u007F-\u009F\u2028\u2029]+', ' ', 'g')) $$;
-- Reads like the people who run the site, or mixes alphabets so that it can look like them.
create function private.poses(t text) returns boolean language sql immutable set search_path = '' as $$
  select regexp_replace(translate(lower(t), '013457|l!', 'oieastiii'), '[^a-z]', '', 'g') like '%signfont%'
    or lower(t) ~ '\y(staff|admin|administrator|moderator|support|official|amplify|aws)\y'
    or (t ~ '[A-Za-z]' and t ~ E'[\u0370-\u03FF\u0400-\u052F]') $$;
create or replace function private.painter(t text) returns text language plpgsql stable set search_path = '' as $$
declare called text := private.clean(t);
begin
  if called is null or called = '' or char_length(called) > 40 or called !~ '[[:alpha:]]' or called ~ '[@/<>]' then raise exception 'name_needed'; end if;
  if private.poses(called) then raise exception 'name_poses'; end if;
  if private.screen(called) = 2 then raise exception 'name_refused'; end if;
  return called;
end $$;

-- ---- reports
-- A page nobody has checked stays open after a report, but its picture is covered until a person has looked: the picture is
-- the part that can hurt somebody, and the painter's work goes on without it. Only the checker closes a page.
alter table public.shelf add column picture_is text not null default 'new' check (picture_is in ('new', 'covered', 'seen'));
create or replace function public.shelf_report(id_ uuid, reason_ text, note_ text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.shelf where id = id_ and state in ('open', 'listed')) then raise exception 'not_there'; end if;
  if reason_ is null or reason_ not in ('mine', 'rude', 'person', 'other') then raise exception 'bad_reason'; end if;
  update public.shelf set picture_is = 'covered' where id = id_ and state = 'open' and picture_is = 'new';
  if (select count(*) from public.reports where shelf_id = id_) >= 10 then return; end if; -- enough to act on, and one page cannot use up the day's reports
  perform private.count_up('report', 1000, 'limit_reports');
  insert into public.reports (shelf_id, reason, note) values (id_, reason_, coalesce(private.clean(note_), ''));
end $$;

-- ---- links
-- A page may have up to four links, one for each painter asked. Each has its own room in the waiting list, so whoever holds one
-- can fill only their own, and the shop can change that one without cutting off the others.
create table public.links (
  key      text primary key default replace(gen_random_uuid()::text, '-', ''),
  shelf_id uuid not null references public.shelf(id) on delete cascade,
  n        int not null check (n between 1 and 4),
  unique (shelf_id, n)
);
alter table public.links enable row level security; -- no policy, no grant: the owner is given them by shelf_page
insert into public.links (key, shelf_id, n) select key, id, 1 from public.shelf;
create function private.first_link() returns trigger language plpgsql security definer set search_path = '' as $$
begin insert into public.links (shelf_id, n) values (new.id, 1); return null; end $$;
create trigger shelf_first_link after insert on public.shelf for each row execute function private.first_link();
alter table public.fixes add column via text not null default '', add column link int not null default 1; -- `via` is the key it came by, granted to nobody
grant select (link) on public.fixes to authenticated;

create or replace function public.fix_send(id_ uuid, key_ text, sender_ text, name_ text, char_ text, glyph_ jsonb) returns bigint language plpgsql security definer set search_path = '' as $$
declare s public.shelf; l public.links; f bytea; hhea bytea; who text := md5(sender_); called text; sent bigint;
begin
  select * into s from public.shelf where id = id_ and state in ('open', 'listed') for no key update; -- one at a time per page, so the counts below hold
  select * into l from public.links where shelf_id = s.id and key = key_;
  if l.key is null or sender_ is null or char_length(sender_) not between 16 and 64 then raise exception 'no_key'; end if;
  called := private.painter(name_);
  if private.has_letter(s.letters, char_) is not true then raise exception 'no_letter'; end if;
  f := decode(s.ttf, 'base64'); hhea := private.font_table(f, 'hhea'); perform private.outline(glyph_, private.i16(hhea, 6), private.i16(hhea, 4));
  delete from public.fixes where shelf_id = id_ and char = char_ and sender = who and via = l.key and state = 'waiting'; -- a second try replaces the first
  if (select count(*) from public.fixes where shelf_id = id_ and via = l.key and state = 'waiting') >= 6 then raise exception 'limit_waiting'; end if;
  perform private.count_up('fix ' || l.key, 12, 'limit_fixes');
  perform private.count_up('fix ' || id_, 60, 'limit_fixes');
  perform private.count_up('fix *', 2000, 'limit_site');
  insert into public.fixes (shelf_id, char, glyph, name, sender, base, via, link) values (id_, char_, glyph_, called, who, s.version, l.key, l.n) returning id into sent;
  return sent;
end $$;

-- A new key for one link: what was sent by the old one still opens the page, but no longer sends letters.
drop function public.key_new(uuid);
create function public.key_new(id_ uuid, n_ int default 1) returns text language plpgsql security definer set search_path = '' as $$
declare k text;
begin
  update public.links set key = default where shelf_id = id_ and n = n_ and (select private.owns(id_)) returning key into k;
  if k is null then raise exception 'not_yours'; end if;
  return k;
end $$;
create function public.link_add(id_ uuid) returns int language plpgsql security definer set search_path = '' as $$
declare n_ int;
begin
  perform 1 from public.shelf where id = id_ and owner_id = (select auth.uid()) for no key update;
  if not found then raise exception 'not_yours'; end if;
  select max(n) + 1 into n_ from public.links where shelf_id = id_;
  if n_ > 4 then raise exception 'limit_links'; end if;
  insert into public.links (shelf_id, n) values (id_, n_);
  return n_;
end $$;

create or replace function public.shelf_page(id_ uuid, key_ text default null) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('id', s.id, 'shop', s.shop, 'town', s.town, 'words', s.words, 'letters', s.letters, 'ttf', s.ttf, 'state', s.state, 'version', s.version,
    'picture', case when s.picture_is <> 'covered' or who.mine or who.checks then s.picture end, 'covered', s.picture_is = 'covered' and s.picture is not null, 'mine', who.mine,
    'reported', case when who.mine then exists (select 1 from public.reports r where r.shelf_id = s.id) end,
    'links', case when who.mine then (select json_agg(json_build_object('n', l.n, 'key', l.key) order by l.n) from public.links l where l.shelf_id = s.id) end,
    'redraw', s.state in ('open', 'listed') and exists (select 1 from public.links l where l.shelf_id = s.id and l.key = key_),
    'history', (select coalesce(json_agg(json_build_object('n', v.n, 'char', v.char, 'name', v.name, 'at', v.created_at) order by v.n desc), '[]') from public.versions v where v.shelf_id = s.id))
  from public.shelf s, lateral (select s.owner_id is not distinct from (select auth.uid()) mine, (select private.is_admin()) checks) who
  where s.id = id_ and (s.state in ('open', 'listed') or who.mine or who.checks) $$;
alter table public.shelf drop column key;

-- ---- the checker: reported pages come first, and what they pass is not covered again
create or replace function public.shelf_decide(id_ uuid, verdict text, seen_ int default null) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'not_admin'; end if;
  if verdict is null or verdict not in ('listed', 'refused') then raise exception 'bad_verdict'; end if;
  update public.shelf set state = verdict, picture_is = case verdict when 'listed' then 'seen' else picture_is end where id = id_ and state in ('open', 'held', 'listed') and (seen_ is null or version = seen_);
  if not found then raise exception 'moved_on'; end if;
  delete from public.reports where shelf_id = id_;
end $$;
create or replace function public.shelf_queue() returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'not_admin'; end if;
  return (select coalesce(json_agg(q), '[]') from (
    select s.id, s.shop, s.town, s.words, s.picture, s.ttf, s.letters, s.state, s.flagged, s.version,
      (select coalesce(json_agg(json_build_object('reason', r.reason, 'note', r.note)), '[]') from public.reports r where r.shelf_id = s.id) as reports
    from public.shelf s, lateral (select exists (select 1 from public.reports r where r.shelf_id = s.id) reported) x where s.state in ('open', 'held') or (x.reported and s.state = 'listed')
    order by x.reported desc, s.state = 'held' desc, s.published_at limit 20) q);
end $$;

-- ---- putting a page up: the same guard as before, on cleaned words, and a shop that names itself like the site waits for a person
create or replace function private.shelf_guard() returns trigger language plpgsql security definer set search_path = '' as $$
declare size bigint; verdict int; total bigint;
begin
  if tg_op = 'DELETE' then
    update private.tally set bytes = greatest(0, bytes - octet_length(old.ttf) - coalesce(octet_length(old.picture), 0));
    return old;
  end if;
  new.shop := private.clean(new.shop); new.town := private.clean(new.town); new.words := private.clean(new.words);
  verdict := private.screen(concat_ws(' ', new.shop, new.town, new.words));
  if verdict = 2 then raise exception 'words_refused'; end if;
  new.flagged := verdict = 1 or private.poses(new.shop);
  begin perform decode(new.ttf, 'base64'), decode(new.picture, 'base64'); exception when others then raise exception 'bad_file'; end;
  perform private.font_check(decode(new.ttf, 'base64'));
  new.letters := jsonb_build_object('sign', new.letters->>'sign', 'parts', new.letters->>'parts', 'pen', new.letters->>'pen')
    || case when (new.letters->>'board') ~ '^#[0-9a-f]{6}$' and (new.letters->>'ink') ~ '^#[0-9a-f]{6}$' then jsonb_build_object('board', new.letters->>'board', 'ink', new.letters->>'ink') else '{}' end;
  if (select count(*) from public.shelf where owner_id = new.owner_id) >= 12 then raise exception 'limit_own'; end if;
  delete from private.counts where day < current_date - 7;
  perform private.count_up('*', 150, 'limit_site');
  perform private.count_up(new.owner_id, 6, 'limit_day');
  size := octet_length(new.ttf) + coalesce(octet_length(new.picture), 0);
  update private.tally set bytes = bytes + size returning bytes into total;
  if total > 600000000 then raise exception 'limit_full'; end if; -- the free plan gives 1 GB
  return new;
end $$;

revoke execute on all functions in schema private from public;
grant execute on function private.owns(uuid) to authenticated;
revoke execute on function public.key_new(uuid, int), public.link_add(uuid) from public;
grant execute on function public.key_new(uuid, int), public.link_add(uuid) to authenticated;
