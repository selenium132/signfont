-- The shelf: fonts (and repainted signs) that shop owners chose to show.
--   draft  only its owner reads it          open     anyone holding the link reads it; not in the list
--   held   link closed until a person looks listed   checked by a person, in the list
--   refused only its owner sees that it was refused
create schema private;

create table public.shelf (
  id           uuid primary key default gen_random_uuid(),
  owner_id     text not null default auth.uid() references auth."user"(id) on delete cascade,
  shop         text not null default '' check (char_length(shop) <= 60),
  town         text not null default '' check (char_length(town) <= 60),
  words        text not null check (char_length(words) between 1 and 60),
  letters      jsonb not null check (jsonb_typeof(letters) = 'object' and letters ?& array['sign', 'parts', 'pen'] and octet_length(letters::text) <= 2000),
  ttf          text not null check (octet_length(ttf) <= 160000 and left(ttf, 6) = 'AAEAAA'),            -- base64, 120 KB of TrueType
  picture      text check (octet_length(picture) <= 280000 and left(picture, 4) = '/9j/'),                -- base64, 210 KB of JPEG
  state        text not null default 'draft' check (state in ('draft', 'open', 'held', 'listed', 'refused')),
  flagged      boolean not null default false,
  created_at   timestamptz not null default now(),
  published_at timestamptz
);
create index shelf_owner_idx on public.shelf (owner_id);
create index shelf_listed_idx on public.shelf (published_at desc) where state = 'listed';

create table public.reports (
  id         bigint generated always as identity primary key,
  shelf_id   uuid not null references public.shelf(id) on delete cascade,
  reason     text not null check (reason in ('mine', 'rude', 'person', 'other')),
  note       text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now()
);
create index reports_shelf_idx on public.reports (shelf_id);

create table public.admins (user_id text primary key references auth."user"(id) on delete cascade);

create table private.counts (day date not null, who text not null, n int not null, primary key (day, who));
create table private.tally (one boolean primary key default true check (one), bytes bigint not null);
insert into private.tally (bytes) values (0);
create table private.blocked (hash text primary key, hard boolean not null);

alter table public.shelf enable row level security;
alter table public.reports enable row level security;   -- no policy, no grant: reached only through the functions below
alter table public.admins enable row level security;
alter table private.counts enable row level security;
alter table private.tally enable row level security;
alter table private.blocked enable row level security;

create policy "shelf_read_listed" on public.shelf for select to anon using (state = 'listed');
create policy "shelf_read_listed_or_own" on public.shelf for select to authenticated using (state = 'listed' or owner_id = (select auth.uid()));
create policy "shelf_insert_own" on public.shelf for insert to authenticated with check (owner_id = (select auth.uid()) and state = 'draft');
create policy "shelf_delete_own" on public.shelf for delete to authenticated using (owner_id = (select auth.uid()));
create policy "admins_see_self" on public.admins for select to authenticated using (user_id = (select auth.uid()));

-- Column grants: nobody can read whose a row is, or write its state. There is no update at all.
grant select (id, shop, town, words, letters, ttf, picture, state, published_at) on public.shelf to anon, authenticated;
grant insert (shop, town, words, letters, ttf, picture) on public.shelf to authenticated;
grant delete on public.shelf to authenticated;
grant select on public.admins to authenticated;

-- Adds one to today's count and refuses past the limit. A refusal rolls the count back with the rest.
create function private.count_up(who_ text, most int, says text) returns void language plpgsql set search_path = '' as $$
declare total int;
begin
  insert into private.counts as c (day, who, n) values (current_date, who_, 1) on conflict (day, who) do update set n = c.n + 1 returning n into total;
  if total > most then raise exception '%', says; end if;
end $$;

-- 0 fine, 1 a person should look first, 2 refused. Words are stored as hashes so that this repository does not print them.
create function private.screen(t text) returns int language plpgsql stable set search_path = '' as $$
declare low text := lower(normalize(t, NFKC)); plain text := translate(lower(normalize(t, NFKC)), '013457@$!', 'oieastasi'); run text; worst int := 0;
begin
  if exists (select 1 from regexp_split_to_table(low, '[^[:alpha:]]+') w join private.blocked b on b.hash = md5(w) where b.hard)
  or exists (select 1 from regexp_split_to_table(plain, '[^[:alpha:]]+') w join private.blocked b on b.hash = md5(w) where b.hard) then return 2; end if;
  if exists (select 1 from regexp_split_to_table(plain, '[^[:alpha:]]+') w join private.blocked b on b.hash = md5(w)) then worst := 1; end if;
  -- letters typed one by one (f o o) are read together; longer words and Japanese are also looked for inside other words. Only ever held.
  select string_agg(w, '' order by n) into run from regexp_split_to_table(plain, '[^[:alpha:]]+') with ordinality as x(w, n) where char_length(w) = 1;
  if exists (select 1 from private.blocked b where b.hard and b.hash = md5(run)) then worst := 1; end if;
  if exists (select 1 from regexp_split_to_table(plain, '[^[:alpha:]]+') w, generate_series(1, char_length(w)) i, generate_series(2, 12) n join private.blocked b on b.hard
             where i + n - 1 <= char_length(w) and (n >= 5 or w ~ '[^a-z]') and b.hash = md5(substr(w, i, n))) then worst := 1; end if;
  return worst;
end $$;

create function private.shelf_guard() returns trigger language plpgsql security definer set search_path = '' as $$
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
  if (select count(*) from public.shelf where owner_id = new.owner_id) >= 12 then raise exception 'limit_own'; end if;
  delete from private.counts where day < current_date - 7;
  perform private.count_up('*', 150, 'limit_site');
  perform private.count_up(new.owner_id, 6, 'limit_day');
  size := octet_length(new.ttf) + coalesce(octet_length(new.picture), 0);
  update private.tally set bytes = bytes + size returning bytes into total;
  if total > 600000000 then raise exception 'limit_full'; end if; -- the free plan gives 1 GB
  return new;
end $$;
create trigger shelf_guard before insert or delete on public.shelf for each row execute function private.shelf_guard();

create function private.is_admin() returns boolean language sql stable security definer set search_path = ''
  as $$ select exists (select 1 from public.admins where user_id = (select auth.uid())) $$;

create function public.shelf_publish(id_ uuid, rights boolean) returns text language plpgsql security definer set search_path = '' as $$
declare now_ text;
begin
  if rights is not true then raise exception 'rights_needed'; end if;
  update public.shelf set state = case when flagged then 'held' else 'open' end, published_at = now()
    where id = id_ and owner_id = (select auth.uid()) and state = 'draft' returning state into now_;
  if now_ is null then raise exception 'not_yours'; end if;
  return now_;
end $$;

-- One page by its link. A table policy could not do this: a row anon may select can also be listed by anon.
create function public.shelf_page(id_ uuid) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('id', id, 'shop', shop, 'town', town, 'words', words, 'letters', letters, 'ttf', ttf, 'picture', picture, 'state', state,
    'mine', owner_id is not distinct from (select auth.uid()))
  from public.shelf where id = id_ and (state in ('open', 'listed') or owner_id = (select auth.uid()) or (select private.is_admin())) $$;

create function public.shelf_mine() returns table (id uuid, shop text, town text, words text, state text, created_at timestamptz) language sql stable security definer set search_path = '' as $$
  select s.id, s.shop, s.town, s.words, s.state, s.created_at from public.shelf s where s.owner_id = (select auth.uid()) order by s.created_at desc $$;

-- Anyone can report. A page nobody has checked closes at once; a checked page stays up and goes back in the queue.
create function public.shelf_report(id_ uuid, reason_ text, note_ text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.shelf where id = id_ and state in ('open', 'listed')) then raise exception 'not_there'; end if;
  perform private.count_up('report', 300, 'limit_reports');
  if (select count(*) from public.reports where shelf_id = id_) < 20 then insert into public.reports (shelf_id, reason, note) values (id_, reason_, coalesce(note_, '')); end if;
  update public.shelf set state = 'held' where id = id_ and state = 'open';
end $$;

create function public.shelf_queue() returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'not_admin'; end if;
  return (select coalesce(json_agg(q), '[]') from (
    select s.id, s.shop, s.town, s.words, s.picture, s.ttf, s.letters, s.state, s.flagged,
      (select coalesce(json_agg(json_build_object('reason', r.reason, 'note', r.note)), '[]') from public.reports r where r.shelf_id = s.id) as reports
    from public.shelf s where s.state in ('open', 'held') or exists (select 1 from public.reports r where r.shelf_id = s.id and s.state = 'listed')
    order by s.state = 'held' desc, s.published_at limit 20) q);
end $$;

create function public.shelf_decide(id_ uuid, verdict text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'not_admin'; end if;
  if verdict is null or verdict not in ('listed', 'refused') then raise exception 'bad_verdict'; end if;
  update public.shelf set state = verdict where id = id_ and state in ('open', 'held', 'listed');
  delete from public.reports where shelf_id = id_;
end $$;

revoke execute on all functions in schema private from public;
revoke execute on function public.shelf_publish(uuid, boolean), public.shelf_page(uuid), public.shelf_mine(), public.shelf_report(uuid, text, text), public.shelf_queue(), public.shelf_decide(uuid, text) from public;
grant execute on function public.shelf_page(uuid), public.shelf_report(uuid, text, text) to anon, authenticated;
grant execute on function public.shelf_publish(uuid, boolean), public.shelf_mine(), public.shelf_queue(), public.shelf_decide(uuid, text) to authenticated;
