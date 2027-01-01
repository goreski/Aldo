alter table sjednica add column stvorena integer not null default 0;
alter table sjednica add column koristena integer not null default 0;
alter table sjednica add column uredjaj text not null default '';
alter table sjednica add column adresa text;
update sjednica set stvorena = unixepoch() * 1000, koristena = unixepoch() * 1000;
create index sjednica_korisnika on sjednica (korisnik_id);

create table prijava (
  id integer primary key,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  korisnik_id text references korisnik,
  ishod text not null check (ishod in ('uspjela', 'neuspjela', 'kod', 'lozinka', 'dvokorak', 'bez-dvokoraka')),
  uredjaj text not null,
  adresa text
) strict;
create index prijava_korisnika on prijava (korisnik_id, id);

alter table korisnik add column dvokorak text;
alter table korisnik add column dvokorak_zadnji integer not null default 0;
create table rezervni_kod (
  otisak text not null,
  korisnik_id text not null references korisnik,
  primary key (korisnik_id, otisak)
) strict, without rowid;
