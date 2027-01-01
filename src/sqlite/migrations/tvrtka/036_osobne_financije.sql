create table budzet_racun (
  id text primary key,
  naziv text not null check (trim(naziv) <> ''),
  iban text unique
) strict;

create table budzet_izvod (
  id text primary key,
  racun_id text not null references budzet_racun,
  od text not null check (od is date(od)),
  do text not null check (do is date(do) and do >= od),
  pocetno integer,
  zavrsno integer,
  dokument_id text references dokument,
  dodao_id text not null references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  check ((pocetno is null) = (zavrsno is null))
) strict;

create table budzet_stavka (
  id text primary key,
  racun_id text not null references budzet_racun,
  izvod_id text references budzet_izvod on delete cascade,
  datum text not null check (datum is date(datum)),
  iznos integer not null check (iznos <> 0),
  podaci text not null check (json_valid(podaci)),
  kategorija text,
  izvor text check (izvor in ('aldo', 'agent', 'osoba')),
  check ((kategorija is null) = (izvor is null))
) strict;
create index budzet_stavka_datum on budzet_stavka (datum);
create index budzet_stavka_racun on budzet_stavka (racun_id, datum);
create index budzet_stavka_izvod on budzet_stavka (izvod_id);

create table budzet_postavke (
  jedna integer primary key check (jedna = 1),
  podaci text not null check (json_valid(podaci))
) strict;

create table arhiv_zapis (
  id text primary key,
  podaci text not null check (json_valid(podaci)),
  spremio_id text not null references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) strict;
create table arhiv_dokument (
  zapis_id text not null references arhiv_zapis on delete cascade,
  rb integer not null,
  dokument_id text not null references dokument,
  primary key (zapis_id, dokument_id)
) strict, without rowid;

create table imovina_osobe (
  id text primary key,
  podaci text not null check (json_valid(podaci)),
  spremio_id text not null references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) strict;
