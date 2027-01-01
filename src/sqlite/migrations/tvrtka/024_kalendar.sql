create table kalendar_postavke (
  id integer primary key check (id = 1),
  podaci text not null check (json_valid(podaci))
) strict;

create table podsjetnik (
  id text primary key,
  datum text not null check (datum is date(datum)),
  tekst text not null check (tekst <> ''),
  upisao_id text not null references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) strict;
create index podsjetnik_datum on podsjetnik (datum);

create table rok_obavljen (
  kljuc text primary key,
  obavio_id text not null references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) strict;
