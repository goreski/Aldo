create table model (
  jedan integer primary key check (jedan = 1),
  postavke text not null check (json_valid(postavke))
) strict;

alter table korisnik add column za_osobu text references korisnik;
create unique index korisnik_pomocnik on korisnik (za_osobu) where za_osobu is not null;

create table potrosnja (
  mjesec text not null check (mjesec glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]'),
  korisnik_id text not null references korisnik,
  ulaz integer not null,
  predmemorija integer not null,
  izlaz integer not null,
  primary key (mjesec, korisnik_id)
) strict, without rowid;
