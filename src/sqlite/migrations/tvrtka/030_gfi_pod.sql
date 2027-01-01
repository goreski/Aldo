create table rgfi_pod (
  godina integer primary key,
  podaci text not null check (json_valid(podaci)),
  spremio_id text not null references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) strict;
