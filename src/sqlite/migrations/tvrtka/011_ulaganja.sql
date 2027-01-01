create table osobni_podaci (
  jedna integer primary key check (jedna = 1),
  podaci text not null check (json_valid(podaci))
) strict;

create table ulaganje (
  id text primary key,
  datum text not null check (datum is date(datum)),
  vrsta text not null check (vrsta in ('kupnja', 'prodaja', 'podjela')),
  podaci text not null check (json_valid(podaci)),
  referenca text unique,
  predlozio_id text not null references korisnik,
  potvrdio_id text references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) strict;
create index ulaganje_datum on ulaganje (datum);
create trigger ulaganje_potvrda before insert on ulaganje begin
  select raise(abort, 'KN002: Ulaganje potvrđuje osoba') where new.potvrdio_id is not null and not exists (select 1 from korisnik where id = new.potvrdio_id and vrsta = 'osoba');
end;
create trigger ulaganje_izmjena before update on ulaganje begin
  select raise(abort, 'KN002: Ulaganje potvrđuje osoba') where new.potvrdio_id is not null and not exists (select 1 from korisnik where id = new.potvrdio_id and vrsta = 'osoba');
  select raise(abort, 'KN003: Potvrđeno ulaganje mijenja samo osoba') where old.potvrdio_id is not null and new.potvrdio_id is null;
end;
