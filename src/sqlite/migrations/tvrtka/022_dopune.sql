create table dopuna (
  id text primary key,
  vrsta text not null check (vrsta <> ''),
  podaci text not null check (json_valid(podaci)),
  nedostaje text not null check (json_type(nedostaje) = 'array'),
  pitanje text,
  dokument_id text references dokument,
  predlozio_id text not null references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) strict;
