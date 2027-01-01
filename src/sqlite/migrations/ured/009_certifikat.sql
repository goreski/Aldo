create table certifikat (
  tvrtka_id text primary key references tvrtka on delete cascade,
  okolina text not null check (okolina in ('test', 'produkcija')),
  kljuc text not null,
  certifikat text not null,
  vlasnik text not null,
  izdao text not null,
  vrijedi_do text not null
) strict, without rowid;

alter table korisnik add column oib text;
