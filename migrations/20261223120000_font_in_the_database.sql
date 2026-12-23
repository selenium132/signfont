-- The database reads and writes the font itself. A font is let in only in the exact form Signfont writes, and a new version
-- is made here, from the old font and one checked outline. No browser, the owner's included, ever uploads a version.
create function private.u16(f bytea, o int) returns int language sql immutable set search_path = '' as $$ select (get_byte(f, o) << 8) + get_byte(f, o + 1) $$;
create function private.i16(f bytea, o int) returns int language sql immutable set search_path = '' as $$ select ((get_byte(f, o) # 128) << 8) + get_byte(f, o + 1) - 32768 $$;
create function private.u32(f bytea, o int) returns bigint language sql immutable set search_path = '' as $$
  select (get_byte(f, o)::bigint << 24) + (get_byte(f, o + 1) << 16) + (get_byte(f, o + 2) << 8) + get_byte(f, o + 3) $$;
create function private.b16(v int) returns bytea language sql immutable set search_path = '' as $$ select substring(int4send(v) from 3 for 2) $$;
create function private.b32(v bigint) returns bytea language sql immutable set search_path = '' as $$ select substring(int8send(v) from 5 for 4) $$;
create function private.pad4(f bytea) returns bytea language sql immutable set search_path = '' as $$ select f || substring('\x000000'::bytea from 1 for (4 - length(f) % 4) % 4) $$;
-- `f` must be a multiple of four long
create function private.checksum(f bytea) returns bigint language sql immutable set search_path = '' as $$
  select coalesce(sum((get_byte(f, i)::bigint << 24) + (get_byte(f, i + 1) << 16) + (get_byte(f, i + 2) << 8) + get_byte(f, i + 3)), 0)::bigint & 4294967295
  from generate_series(0, length(f) - 1, 4) i $$;

create function private.font_table(f bytea, tag text) returns bytea language plpgsql immutable set search_path = '' as $$
begin
  for i in 0 .. private.u16(f, 4) - 1 loop
    if substring(f from 13 + 16 * i for 4) = convert_to(tag, 'UTF8') then
      return substring(f from private.u32(f, 20 + 16 * i)::int + 1 for private.u32(f, 24 + 16 * i)::int);
    end if;
  end loop;
  raise exception 'bad_font';
end $$;

-- Refuses anything that is not a whole, consistent font of the kind Signfont writes: known tables only, laid end to end,
-- every checksum right, and every letter a plain outline that fills its own bytes exactly. No programs, no composites.
create function private.font_check(f bytea) returns void language plpgsql immutable set search_path = '' as $$
declare size int := length(f); n int; at_ bigint; len bigint; want bigint; tag text; tags text[] := '{}'; part bytea;
  head bytea; loca bytea; glyf bytea; glyphs int; a bigint; b bigint; nc int; last int; e int; o int; pts int;
begin
  if size is null or size < 500 or size > 120000 or size % 4 <> 0 or private.u32(f, 0) <> 65536 then raise exception 'bad_font'; end if;
  n := private.u16(f, 4); if n not between 10 and 11 then raise exception 'bad_font'; end if;
  want := 12 + 16 * n;
  for i in 0 .. n - 1 loop
    tag := convert_from(substring(f from 13 + 16 * i for 4), 'UTF8'); at_ := private.u32(f, 20 + 16 * i); len := private.u32(f, 24 + 16 * i);
    if tag <> all (array['OS/2', 'cmap', 'glyf', 'head', 'hhea', 'hmtx', 'kern', 'loca', 'maxp', 'name', 'post']) or tag = any (tags) or at_ <> want or len = 0 or at_ + len > size then raise exception 'bad_font'; end if;
    tags := tags || tag; part := private.pad4(substring(f from at_::int + 1 for len::int)); want := at_ + length(part);
    if tag = 'head' then part := overlay(part placing '\x00000000'::bytea from 9); end if;
    if private.checksum(part) <> private.u32(f, 16 + 16 * i) then raise exception 'bad_font'; end if;
  end loop;
  if want <> size or not tags @> array['OS/2', 'cmap', 'glyf', 'head', 'hhea', 'hmtx', 'loca', 'maxp', 'name', 'post'] or private.checksum(f) <> 2981146554 then raise exception 'bad_font'; end if;

  head := private.font_table(f, 'head'); loca := private.font_table(f, 'loca'); glyf := private.font_table(f, 'glyf'); glyphs := private.u16(private.font_table(f, 'maxp'), 4);
  if length(head) <> 54 or private.u32(head, 12) <> 1594834165 or private.u16(head, 18) <> 1000 or private.u16(head, 50) <> 1 or glyphs not between 2 and 400
    or length(loca) <> 4 * (glyphs + 1) or length(private.font_table(f, 'hmtx')) <> 4 * glyphs or private.u16(private.font_table(f, 'hhea'), 34) <> glyphs
    or private.u32(loca, 0) <> 0 or private.u32(loca, 4 * glyphs) <> length(glyf) then raise exception 'bad_font'; end if;
  for g in 0 .. glyphs - 1 loop
    a := private.u32(loca, 4 * g); b := private.u32(loca, 4 * g + 4); continue when a = b;
    if b < a or b > length(glyf) then raise exception 'bad_font'; end if;
    nc := private.i16(glyf, a::int); if nc not between 1 and 400 then raise exception 'bad_font'; end if;
    last := -1; o := a::int + 10;
    for c in 1 .. nc loop e := private.u16(glyf, o); if e <= last then raise exception 'bad_font'; end if; last := e; o := o + 2; end loop;
    pts := last + 1; len := 12 + 2 * nc + 5 * pts;
    if private.u16(glyf, o) <> 0 or b - a <> len + (4 - len % 4) % 4 or btrim(substring(glyf from o + 3 for pts), '\x0001'::bytea) <> ''::bytea then raise exception 'bad_font'; end if;
  end loop;
exception when others then raise exception 'bad_font'; -- reading past the end lands here too
end $$;

-- Which outline a character uses. Signfont writes one character map, format 4, 20 bytes into the table.
create function private.glyph_of(f bytea, ch text) returns int language plpgsql immutable set search_path = '' as $$
declare m bytea := private.font_table(f, 'cmap'); n int := private.u16(m, 26); c int := ascii(ch); s int;
begin
  for i in 0 .. n / 2 - 1 loop
    if c <= private.u16(m, 34 + 2 * i) then s := private.u16(m, 36 + n + 2 * i); return case when c >= s then (c + private.u16(m, 36 + 2 * n + 2 * i)) & 65535 else 0 end; end if;
  end loop;
  return 0;
end $$;

-- An outline sent by a person: {"adv": 480, "loops": [[x, y, on, x, y, on, ...], ...]}. Whole numbers, inside the font's own
-- line, enough points to be a letter and no more, and some ink in it. Returned as the bytes TrueType stores.
create function private.outline(shape jsonb, low int, high int) returns bytea language plpgsql immutable set search_path = '' as $$
declare l jsonb; v int[]; n int; total int := 0; area bigint := 0; ends bytea := ''; flags bytea := ''; xs bytea := ''; ys bytea := ''; px int := 0; py int := 0;
  x int; y int; j int; x0 int := 9999; x1 int := -9999; y0 int := 9999; y1 int := -9999; adv int;
begin
  if jsonb_typeof(shape) <> 'object' or octet_length(shape::text) > 16000 or jsonb_typeof(shape->'loops') <> 'array' or jsonb_array_length(shape->'loops') not between 1 and 12 then raise exception 'bad_shape'; end if;
  adv := (shape->>'adv')::int;
  for l in select * from jsonb_array_elements(shape->'loops') loop
    select array_agg(q::int order by k) into v from jsonb_array_elements_text(l) with ordinality as t(q, k); -- "1.5" and "x" do not cast
    n := cardinality(v) / 3; total := total + n;
    if n is null or n < 3 or cardinality(v) % 3 <> 0 or total > 400 then raise exception 'bad_shape'; end if;
    for i in 0 .. n - 1 loop
      x := v[3 * i + 1]; y := v[3 * i + 2]; j := (i + 1) % n;
      if x not between -300 and 1700 or y not between low and high or v[3 * i + 3] not in (0, 1) then raise exception 'bad_shape'; end if;
      area := area + x * v[3 * j + 2] - v[3 * j + 1] * y;
      flags := flags || case v[3 * i + 3] when 1 then '\x01'::bytea else '\x00'::bytea end; xs := xs || private.b16(x - px); ys := ys || private.b16(y - py); px := x; py := y;
      x0 := least(x0, x); x1 := greatest(x1, x); y0 := least(y0, y); y1 := greatest(y1, y);
    end loop;
    ends := ends || private.b16(total - 1);
  end loop;
  if adv is null or adv not between 40 and 1800 or area > -2000 or x1 > adv + 200 then raise exception 'bad_shape'; end if; -- outer loops run clockwise, so ink is negative
  return private.pad4(private.b16(jsonb_array_length(shape->'loops')) || private.b16(x0) || private.b16(y0) || private.b16(x1) || private.b16(y1) || ends || '\x0000'::bytea || flags || xs || ys);
exception when others then raise exception 'bad_shape';
end $$;

-- The same font with one letter changed: new outline, new width, every offset and checksum worked out again.
create function private.font_with(f bytea, ch text, shape jsonb, version int) returns bytea language plpgsql immutable set search_path = '' as $$
declare head bytea := private.font_table(f, 'head'); hhea bytea := private.font_table(f, 'hhea'); maxp bytea := private.font_table(f, 'maxp'); hmtx bytea := private.font_table(f, 'hmtx');
  loca bytea := private.font_table(f, 'loca'); glyf bytea := private.font_table(f, 'glyf'); name bytea := private.font_table(f, 'name');
  g int := private.glyph_of(f, ch); body bytea; a int; b int; n int := private.u16(f, 4); glyphs int := private.u16(maxp, 4); adv int := (shape->>'adv')::int; nc int; hit int;
  dir bytea := substring(f from 1 for 12); all_ bytea := ''; part bytea; tag text; at_ int := 12 + 16 * n; out_ bytea;
begin
  if g = 0 then raise exception 'no_letter'; end if;
  body := private.outline(shape, private.i16(hhea, 6), private.i16(hhea, 4)); nc := private.u16(body, 0);
  a := private.u32(loca, 4 * g); b := private.u32(loca, 4 * g + 4);
  glyf := substring(glyf from 1 for a) || body || substring(glyf from b + 1);
  select string_agg(private.b32(private.u32(loca, 4 * i) + case when i > g then length(body) - (b - a) else 0 end), ''::bytea order by i) into loca from generate_series(0, glyphs) i;
  hmtx := overlay(hmtx placing private.b16(adv) || substring(body from 3 for 2) from 4 * g + 1);
  head := overlay(head placing private.b32(version * 65536::bigint) from 5); head := overlay(head placing '\x00000000'::bytea from 9);
  head := overlay(head placing private.b16(least(private.i16(head, 36), private.i16(body, 2))) || private.b16(least(private.i16(head, 38), private.i16(body, 4)))
    || private.b16(greatest(private.i16(head, 40), private.i16(body, 6))) || private.b16(greatest(private.i16(head, 42), private.i16(body, 8))) from 37);
  hhea := overlay(hhea placing private.b16(greatest(private.u16(hhea, 10), adv)) || private.b16(least(private.i16(hhea, 12), private.i16(body, 2)))
    || private.b16(least(private.i16(hhea, 14), adv - private.i16(body, 6))) || private.b16(greatest(private.i16(hhea, 16), private.i16(body, 6))) from 11);
  maxp := overlay(maxp placing private.b16(greatest(private.u16(maxp, 6), private.u16(body, 8 + 2 * nc) + 1)) || private.b16(greatest(private.u16(maxp, 8), nc)) from 7);
  hit := position('\x00560065007200730069006f006e00200031002e0030'::bytea in name); -- "Version 1.0", then two digits: version 3 reads 1.003
  if hit > 0 then name := overlay(name placing (select string_agg(private.b16(ascii(c)), ''::bytea order by k) from string_to_table(lpad((version % 100)::text, 2, '0'), null) with ordinality t(c, k)) from hit + 22); end if;
  for i in 0 .. n - 1 loop
    tag := convert_from(substring(f from 13 + 16 * i for 4), 'UTF8');
    part := case tag when 'head' then head when 'hhea' then hhea when 'maxp' then maxp when 'hmtx' then hmtx when 'loca' then loca when 'glyf' then glyf when 'name' then name else private.font_table(f, tag) end;
    dir := dir || convert_to(tag, 'UTF8') || private.b32(private.checksum(private.pad4(part))) || private.b32(at_ + length(all_)) || private.b32(length(part)); all_ := all_ || private.pad4(part);
  end loop;
  out_ := dir || all_;
  for i in 0 .. n - 1 loop
    if substring(out_ from 13 + 16 * i for 4) = 'head'::bytea then out_ := overlay(out_ placing private.b32((2981146554 - private.checksum(out_) + 4294967296) & 4294967295) from private.u32(out_, 20 + 16 * i)::int + 9); end if;
  end loop;
  perform private.font_check(out_);
  return out_;
end $$;
revoke execute on all functions in schema private from public;
