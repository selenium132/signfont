-- Pass back: a sign painter redraws one letter on the page they were sent, the shop takes it or leaves it, and a letter
-- taken becomes the next version of the font. Writing goes through the functions below; no table here grants insert or update.
--   key     travels in the link the shop sends. A page in the public list can be read by all, but redrawn only with the key
--   sender  a random number kept in the painter's browser, stored hashed: it shows them what became of their own letters
alter table public.shelf add column version int not null default 1, add column key text not null default replace(gen_random_uuid()::text, '-', '');
alter table public.shelf drop constraint shelf_letters_check;
alter table public.shelf add constraint shelf_letters_check check (jsonb_typeof(letters) = 'object' and letters ?& array['sign', 'parts', 'pen'] and octet_length(letters::text) <= 9000);
grant select (version) on public.shelf to anon, authenticated;

create table public.fixes (
  id         bigint generated always as identity primary key,
  shelf_id   uuid not null references public.shelf(id) on delete cascade,
  char       text not null check (char_length(char) = 1),
  glyph      jsonb,                                       -- emptied once decided
  name       text not null check (char_length(name) between 1 and 40),
  sender     text not null,
  base       int not null,                                -- the version they were looking at
  state      text not null default 'waiting' check (state in ('waiting', 'taken', 'left')),
  version    int,                                         -- the version it went into
  created_at timestamptz not null default now()
);
create index fixes_shelf_idx on public.fixes (shelf_id, state);
create table public.versions (
  shelf_id   uuid not null references public.shelf(id) on delete cascade,
  n          int not null,
  ttf        text not null,
  letters    jsonb not null,
  char       text,                                        -- the letter that changed, and who drew it; empty for the first
  name       text,
  created_at timestamptz not null default now(),
  primary key (shelf_id, n)
);
alter table public.fixes enable row level security;
alter table public.versions enable row level security;

-- Only the owner reads the letters waiting and the old fonts, straight from the tables. `sender` is granted to nobody.
create function private.owns(id_ uuid) returns boolean language sql stable security definer set search_path = ''
  as $$ select exists (select 1 from public.shelf where id = id_ and owner_id = (select auth.uid())) $$;
create policy "fixes_read_own_page" on public.fixes for select to authenticated using ((select private.owns(shelf_id)));
create policy "versions_read_own_page" on public.versions for select to authenticated using ((select private.owns(shelf_id)));
grant select (id, shelf_id, char, glyph, name, base, state, created_at) on public.fixes to authenticated;
grant select on public.versions to authenticated;

-- What was already guarded, now with the font opened and read, and with `letters` cut down to the fields it may have.
create or replace function private.shelf_guard() returns trigger language plpgsql security definer set search_path = '' as $$
declare size bigint; verdict int; total bigint;
begin
  if tg_op = 'DELETE' then
    update private.tally set bytes = greatest(0, bytes - octet_length(old.ttf) - coalesce(octet_length(old.picture), 0));
    return old;
  end if;
  verdict := private.screen(concat_ws(' ', new.shop, new.town, new.words));
  if verdict = 2 then raise exception 'words_refused'; end if;
  new.flagged := verdict = 1;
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

-- Every other font that comes or goes is counted too.
create function private.weigh() returns trigger language plpgsql security definer set search_path = '' as $$
declare d bigint := case when tg_op <> 'DELETE' then octet_length(new.ttf) else 0 end - case when tg_op <> 'INSERT' then octet_length(old.ttf) else 0 end; total bigint;
begin
  update private.tally set bytes = greatest(0, bytes + d) returning bytes into total;
  if d > 0 and total > 600000000 then raise exception 'limit_full'; end if;
  return null;
end $$;
create trigger versions_weigh after insert or delete on public.versions for each row execute function private.weigh();
create trigger shelf_weigh after update of ttf on public.shelf for each row execute function private.weigh();

-- The name a painter gives, tidied. Refuses addresses, links and slurs.
create function private.painter(t text) returns text language plpgsql stable set search_path = '' as $$
declare called text := btrim(regexp_replace(normalize(t, NFKC), '\s+', ' ', 'g'));
begin
  if called is null or called = '' or char_length(called) > 40 or called !~ '[[:alpha:]]' or called ~ '[@/<>]' then raise exception 'name_needed'; end if;
  if private.screen(called) = 2 then raise exception 'name_refused'; end if;
  return called;
end $$;
create function private.has_letter(how jsonb, ch text) returns boolean language sql immutable set search_path = '' as $$
  select char_length(ch) = 1 and (strpos(concat(how->>'sign', how->>'parts', how->>'pen'), ch) > 0 or coalesce(how->'hand' ? ch, false)) $$;
-- The record of where each letter came from, with one of them now drawn by `who`.
create function private.by_hand(how jsonb, ch text, who text) returns jsonb language sql immutable set search_path = '' as $$
  select how || jsonb_build_object('sign', replace(how->>'sign', ch, ''), 'parts', replace(how->>'parts', ch, ''), 'pen', replace(how->>'pen', ch, ''), 'hand', coalesce(how->'hand', '{}') || jsonb_build_object(ch, who)) $$;

-- The painter sends one letter. No account: the key, a name, and the limits stand in for one.
create function public.fix_send(id_ uuid, key_ text, sender_ text, name_ text, char_ text, glyph_ jsonb) returns bigint language plpgsql security definer set search_path = '' as $$
declare s public.shelf; f bytea; hhea bytea; who text := md5(sender_); called text; sent bigint;
begin
  select * into s from public.shelf where id = id_ and key = key_ and state in ('open', 'listed') for no key update; -- one at a time per page, so the counts below hold
  if s.id is null then raise exception 'no_key'; end if;
  if sender_ is null or char_length(sender_) not between 16 and 64 then raise exception 'no_key'; end if;
  called := private.painter(name_);
  if private.has_letter(s.letters, char_) is not true then raise exception 'no_letter'; end if;
  f := decode(s.ttf, 'base64'); hhea := private.font_table(f, 'hhea'); perform private.outline(glyph_, private.i16(hhea, 6), private.i16(hhea, 4));
  delete from public.fixes where shelf_id = id_ and char = char_ and sender = who and state = 'waiting'; -- a second try replaces the first
  if (select count(*) from public.fixes where shelf_id = id_ and state = 'waiting') >= 12 then raise exception 'limit_waiting'; end if;
  perform private.count_up('fix ' || id_, 20, 'limit_fixes');
  perform private.count_up('fix *', 400, 'limit_site');
  insert into public.fixes (shelf_id, char, glyph, name, sender, base) values (id_, char_, glyph_, called, who, s.version) returning id into sent;
  return sent;
end $$;

-- Locks the owner's page. `seen_` is the version on their screen: if someone moved on meanwhile, they look again first.
create function private.hold(id_ uuid, seen_ int) returns public.shelf language plpgsql security definer set search_path = '' as $$
declare s public.shelf;
begin
  select * into s from public.shelf where id = id_ and owner_id = (select auth.uid()) for no key update;
  if s.id is null or s.state = 'refused' then raise exception 'not_yours'; end if;
  if s.version is distinct from seen_ then raise exception 'moved_on'; end if;
  return s;
end $$;

create function public.fix_take(id_ uuid, fix_ bigint, seen_ int) returns int language plpgsql security definer set search_path = '' as $$
declare s public.shelf := private.hold(id_, seen_); x public.fixes; n_ int; font text; how jsonb;
begin
  select * into x from public.fixes where id = fix_ and shelf_id = id_ and state = 'waiting' for update;
  if x.id is null then raise exception 'not_waiting'; end if;
  perform private.count_up('take ' || id_, 40, 'limit_takes');
  insert into public.versions (shelf_id, n, ttf, letters, created_at) values (id_, 1, s.ttf, s.letters, s.created_at) on conflict do nothing; -- the first change keeps the first font
  select max(n) + 1 into n_ from public.versions where shelf_id = id_;
  font := translate(encode(private.font_with(decode(s.ttf, 'base64'), x.char, x.glyph, n_), 'base64'), E'\n', '');
  if octet_length(font) > 160000 then raise exception 'bad_shape'; end if;
  how := private.by_hand(s.letters, x.char, x.name);
  insert into public.versions (shelf_id, n, ttf, letters, char, name) values (id_, n_, font, how, x.char, x.name);
  delete from public.versions v where v.shelf_id = id_ and v.n > 1 and v.n <= n_ - 20; -- the first and the last twenty are kept
  update public.shelf set ttf = font, letters = how, version = n_, state = case state when 'listed' then 'open' else state end where id = id_; -- a changed page is checked again before it is listed again
  update public.fixes set state = 'taken', version = n_, glyph = null where id = fix_;
  return n_;
end $$;

create function public.fix_leave(id_ uuid, fix_ bigint) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.fixes set state = 'left', glyph = null where id = fix_ and shelf_id = id_ and state = 'waiting' and (select private.owns(id_));
  if not found then raise exception 'not_waiting'; end if;
end $$;

create function public.version_use(id_ uuid, n_ int, seen_ int) returns int language plpgsql security definer set search_path = '' as $$
declare s public.shelf := private.hold(id_, seen_); v public.versions;
begin
  select * into v from public.versions where shelf_id = id_ and n = n_;
  if v.n is null then raise exception 'not_there'; end if;
  perform private.count_up('take ' || id_, 40, 'limit_takes');
  update public.shelf set ttf = v.ttf, letters = v.letters, version = n_, state = case state when 'listed' then 'open' else state end where id = id_;
  return n_;
end $$;

-- A new key: the link sent before still opens the page, but no longer sends letters.
create function public.key_new(id_ uuid) returns text language plpgsql security definer set search_path = '' as $$
declare k text;
begin
  update public.shelf set key = replace(gen_random_uuid()::text, '-', '') where id = id_ and owner_id = (select auth.uid()) returning key into k;
  if k is null then raise exception 'not_yours'; end if;
  return k;
end $$;

-- What changes while a page is open. Asked every few seconds, so it is small and reads one row and its letters.
create function public.shelf_pulse(id_ uuid, sender_ text default null) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('version', s.version,
    'waiting', case when s.owner_id = (select auth.uid()) then (select coalesce(json_agg(f.id order by f.id), '[]') from public.fixes f where f.shelf_id = s.id and f.state = 'waiting') end,
    'sent', (select coalesce(json_agg(json_build_object('char', f.char, 'state', f.state, 'version', f.version) order by f.id), '[]') from public.fixes f where f.shelf_id = s.id and f.sender = md5(sender_)))
  from public.shelf s where s.id = id_ and (s.state in ('open', 'listed') or s.owner_id = (select auth.uid())) $$;

drop function public.shelf_page(uuid);
create function public.shelf_page(id_ uuid, key_ text default null) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('id', s.id, 'shop', s.shop, 'town', s.town, 'words', s.words, 'letters', s.letters, 'ttf', s.ttf, 'picture', s.picture, 'state', s.state, 'version', s.version,
    'mine', s.owner_id is not distinct from (select auth.uid()), 'key', case when s.owner_id = (select auth.uid()) then s.key end, 'redraw', s.key is not distinct from key_ and s.state in ('open', 'listed'),
    'history', (select coalesce(json_agg(json_build_object('n', v.n, 'char', v.char, 'name', v.name, 'at', v.created_at) order by v.n desc), '[]') from public.versions v where v.shelf_id = s.id))
  from public.shelf s where s.id = id_ and (s.state in ('open', 'listed') or s.owner_id = (select auth.uid()) or (select private.is_admin())) $$;

drop function public.shelf_mine();
create function public.shelf_mine() returns table (id uuid, shop text, town text, words text, state text, version int, waiting bigint, created_at timestamptz) language sql stable security definer set search_path = '' as $$
  select s.id, s.shop, s.town, s.words, s.state, s.version, (select count(*) from public.fixes f where f.shelf_id = s.id and f.state = 'waiting'), s.created_at
  from public.shelf s where s.owner_id = (select auth.uid()) order by s.created_at desc $$;

-- The checker lists the version they looked at, not one taken a moment later.
drop function public.shelf_decide(uuid, text);
create function public.shelf_decide(id_ uuid, verdict text, seen_ int default null) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'not_admin'; end if;
  if verdict is null or verdict not in ('listed', 'refused') then raise exception 'bad_verdict'; end if;
  update public.shelf set state = verdict where id = id_ and state in ('open', 'held', 'listed') and (seen_ is null or version = seen_);
  if not found then raise exception 'moved_on'; end if;
  delete from public.reports where shelf_id = id_;
end $$;
create or replace function public.shelf_queue() returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'not_admin'; end if;
  return (select coalesce(json_agg(q), '[]') from (
    select s.id, s.shop, s.town, s.words, s.picture, s.ttf, s.letters, s.state, s.flagged, s.version,
      (select coalesce(json_agg(json_build_object('reason', r.reason, 'note', r.note)), '[]') from public.reports r where r.shelf_id = s.id) as reports
    from public.shelf s where s.state in ('open', 'held') or exists (select 1 from public.reports r where r.shelf_id = s.id and s.state = 'listed')
    order by s.state = 'held' desc, s.published_at limit 20) q);
end $$;

revoke execute on all functions in schema private from public;
grant usage on schema private to authenticated;
grant execute on function private.owns(uuid) to authenticated;
revoke execute on function public.fix_send(uuid, text, text, text, text, jsonb), public.fix_take(uuid, bigint, int), public.fix_leave(uuid, bigint), public.version_use(uuid, int, int), public.key_new(uuid),
  public.shelf_pulse(uuid, text), public.shelf_page(uuid, text), public.shelf_mine(), public.shelf_decide(uuid, text, int) from public;
grant execute on function public.fix_send(uuid, text, text, text, text, jsonb), public.shelf_pulse(uuid, text), public.shelf_page(uuid, text) to anon, authenticated;
grant execute on function public.fix_take(uuid, bigint, int), public.fix_leave(uuid, bigint), public.version_use(uuid, int, int), public.key_new(uuid), public.shelf_mine(), public.shelf_decide(uuid, text, int) to authenticated;
