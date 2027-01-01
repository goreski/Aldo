create table razgovor (
  id text primary key,
  korisnik_id text not null references korisnik,
  naslov text not null check (trim(naslov) <> ''),
  promijenjen text not null
) strict;
create index razgovor_korisnik on razgovor (korisnik_id, promijenjen);

create table razgovor_poruka (
  razgovor_id text not null references razgovor on delete cascade,
  redni integer not null,
  tko text not null check (tko in ('osoba', 'pomocnik')),
  tekst text not null,
  dokumenti text not null default '[]' check (json_valid(dokumenti)),
  podrucja text not null default '[]' check (json_valid(podrucja)),
  kada text not null,
  primary key (razgovor_id, redni)
) strict, without rowid;
