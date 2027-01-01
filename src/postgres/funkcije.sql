create or replace function sl_date(d text) returns text language plpgsql immutable as $$ begin
  if d !~ '^\d{4}-\d\d-\d\d$' then return null; end if;
  return to_char(make_date(left(d, 4)::int, substr(d, 6, 2)::int, right(d, 2)::int), 'YYYY-MM-DD');
exception when others then return null; end $$;
create or replace function sl_date_sada() returns text language sql stable as $$ select to_char(statement_timestamp() at time zone 'UTC', 'YYYY-MM-DD') $$;
create or replace function sl_strftime(oblik text, kada text, pomak text default '0 days') returns text language plpgsql stable as $$ begin
  if oblik <> '%Y-%m-%dT%H:%M:%fZ' or kada <> 'now' then raise exception 'strftime: nepodržan oblik'; end if;
  return to_char(statement_timestamp() at time zone 'UTC' + pomak::interval, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
end $$;
create or replace function sl_unixepoch() returns bigint language sql stable as $$ select extract(epoch from statement_timestamp())::bigint $$;

create or replace function sl_length(t text) returns bigint language sql immutable as $$ select char_length(t) $$;
create or replace function sl_length(b bytea) returns bigint language sql immutable as $$ select octet_length(b) $$;
create or replace function sl_iif(u boolean, a anycompatible, b anycompatible) returns anycompatible language sql immutable as $$ select case when u then a else b end $$;
create or replace function sl_iif(u bigint, a anycompatible, b anycompatible) returns anycompatible language sql immutable as $$ select case when u <> 0 then a else b end $$;
create or replace function sl_max(a anycompatible, b anycompatible) returns anycompatible language sql immutable as $$ select case when a is not null and b is not null then greatest(a, b) end $$;
create or replace function sl_min(a anycompatible, b anycompatible) returns anycompatible language sql immutable as $$ select case when a is not null and b is not null then least(a, b) end $$;

create or replace function sl_glob(u text) returns text language sql immutable strict as $$
  select '^' || replace(replace(replace(u, '.', '\.'), '*', '.*'), '?', '.') || '$' $$;

create or replace function sl_json_valid(t text) returns boolean language sql immutable as $$ select t is null or t is json $$;
create or replace function sl_put(p text) returns text[] language sql immutable strict as $$
  select case when p = '$' then '{}'::text[] else string_to_array(substr(p, 3), '.') end $$;
create or replace function sl_vrijednost(j jsonb) returns text language sql immutable as $$
  select case jsonb_typeof(j) when 'boolean' then case when j::text = 'true' then '1' else '0' end when 'null' then null else j #>> '{}' end $$;
create or replace function sl_json_extract(t text, p text) returns text language sql immutable strict as $$ select sl_vrijednost(t::jsonb #> sl_put(p)) $$;
create or replace function sl_json_type(t text, p text default '$') returns text language sql immutable strict as $$
  select case jsonb_typeof(j) when 'string' then 'text' when 'boolean' then j::text when 'number' then case when j::text ~ '[.]' then 'real' else 'integer' end else jsonb_typeof(j) end
  from (select t::jsonb #> sl_put(p) as j) x $$;
create or replace function sl_json_each(t text, p text default '$') returns table (key text, value text) language plpgsql immutable as $$
declare j json := t::json #> sl_put(p); begin
  if json_typeof(j) = 'array' then
    return query select (x.n - 1)::text, case when json_typeof(x.e) in ('object', 'array') then x.e::text else sl_vrijednost(x.e::jsonb) end from json_array_elements(j) with ordinality x (e, n);
  elsif json_typeof(j) = 'object' then
    return query select x.k, case when json_typeof(x.e) in ('object', 'array') then x.e::text else sl_vrijednost(x.e::jsonb) end from json_each(j) x (k, e);
  end if;
end $$;
create or replace function sl_json(t text) returns json language sql immutable as $$ select t::json $$;
create or replace function sl_json_set(t text, p text, v json) returns text language sql immutable as $$ select jsonb_set(t::jsonb, sl_put(p), v::jsonb)::text $$;
create or replace function sl_json_patch(t text, i text) returns text language sql immutable as $$ select jsonb_strip_nulls(t::jsonb || i::jsonb)::text $$;
create or replace function sl_u_popis(s text, v anyelement) returns text language sql immutable as $$ select case when s is null then '[' else s || ',' end || coalesce(to_json(v)::text, 'null') $$;
create or replace function sl_kraj_popisa(s text) returns text language sql immutable as $$ select coalesce(s, '[') || ']' $$;
create or replace function sl_u_popis_teksta(s text, v text) returns text language sql immutable as $$ select sl_u_popis(s, v) $$;
create or replace function sl_u_popis_brojeva(s text, v numeric) returns text language sql immutable as $$ select sl_u_popis(s, v) $$;
create or replace aggregate sl_json_group_array(text) (sfunc = sl_u_popis_teksta, stype = text, finalfunc = sl_kraj_popisa);
create or replace aggregate sl_json_group_array(numeric) (sfunc = sl_u_popis_brojeva, stype = text, finalfunc = sl_kraj_popisa);
create or replace function sl_nadovezi(s text, v text) returns text language sql immutable as $$ select case when v is null then s when s is null then v else s || ',' || v end $$;
create or replace aggregate sl_group_concat(text) (sfunc = sl_nadovezi, stype = text);

create or replace function sl_iz_jsona(t text, p text) returns text language sql immutable strict as $$ select sl_vrijednost(t::jsonb -> p) $$;
do $$ begin create operator ->> (leftarg = text, rightarg = text, function = sl_iz_jsona); exception when duplicate_function then null; end $$;

create or replace view sqlite_schema as
  select 'table' as type, tablename::text as name from pg_tables where schemaname = current_schema() and tablename <> 'aldo_shema';
