create table izvjestaj_raspored (
  id integer primary key check (id = 1),
  podaci text not null
) strict;

create table pd_unos (
  godina integer primary key,
  podaci text not null,
  spremio_id text not null references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) strict;
