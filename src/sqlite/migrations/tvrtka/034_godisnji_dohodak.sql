create table godisnji_dohodak (
  godina integer primary key,
  podaci text not null,
  spremio_id text not null references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) strict;
