create table korisnik (
  id text primary key,
  ime text not null check (trim(ime) <> ''),
  vrsta text not null check (vrsta in ('osoba', 'agent'))
) strict;

create table tvrtka (
  id text primary key,
  naziv text not null check (trim(naziv) <> ''),
  oib text unique check (length(oib) = 11 and oib not glob '*[^0-9]*'),
  mapa text not null unique
) strict;

create table pristup (
  korisnik_id text not null references korisnik,
  tvrtka_id text not null references tvrtka,
  primary key (korisnik_id, tvrtka_id)
) strict, without rowid;
