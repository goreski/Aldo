create table ulaganje_novo (
  id text primary key,
  datum text not null check (datum is date(datum)),
  vrsta text not null check (vrsta in ('kupnja', 'prodaja', 'podjela', 'zamjena', 'dobiveno')),
  podaci text not null check (json_valid(podaci)),
  referenca text unique,
  predlozio_id text not null references korisnik,
  potvrdio_id text references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) strict;
insert into ulaganje_novo (id, datum, vrsta, podaci, referenca, predlozio_id, potvrdio_id, kada)
  select id, datum, vrsta, podaci, referenca, predlozio_id, potvrdio_id, kada from ulaganje order by rowid;
drop table ulaganje;
alter table ulaganje_novo rename to ulaganje;
create index ulaganje_datum on ulaganje (datum);
create trigger ulaganje_potvrda before insert on ulaganje begin
  select raise(abort, 'KN002: Ulaganje potvrđuje osoba') where new.potvrdio_id is not null and not exists (select 1 from korisnik where id = new.potvrdio_id and vrsta = 'osoba');
end;
create trigger ulaganje_izmjena before update on ulaganje begin
  select raise(abort, 'KN002: Ulaganje potvrđuje osoba') where new.potvrdio_id is not null and not exists (select 1 from korisnik where id = new.potvrdio_id and vrsta = 'osoba');
  select raise(abort, 'KN003: Potvrđeno ulaganje mijenja samo osoba') where old.potvrdio_id is not null and new.potvrdio_id is null;
end;

create table primitak_kapitala (
  id text primary key,
  datum text not null check (datum is date(datum)),
  vrsta text not null check (vrsta in ('dividenda', 'kamata', 'pozajmica')),
  podaci text not null check (json_valid(podaci)),
  referenca text unique,
  predlozio_id text not null references korisnik,
  potvrdio_id text references korisnik,
  prijavljeno text check (prijavljeno is date(prijavljeno)),
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) strict;
create index primitak_kapitala_datum on primitak_kapitala (datum);
create trigger primitak_kapitala_potvrda before insert on primitak_kapitala begin
  select raise(abort, 'KN002: Primitak potvrđuje osoba') where new.potvrdio_id is not null and not exists (select 1 from korisnik where id = new.potvrdio_id and vrsta = 'osoba');
end;
create trigger primitak_kapitala_izmjena before update on primitak_kapitala begin
  select raise(abort, 'KN002: Primitak potvrđuje osoba') where new.potvrdio_id is not null and not exists (select 1 from korisnik where id = new.potvrdio_id and vrsta = 'osoba');
  select raise(abort, 'KN003: Potvrđen primitak mijenja samo osoba') where old.potvrdio_id is not null and new.potvrdio_id is null;
  select raise(abort, 'KN003: JOPPD za taj dan označen je kao predan. Prvo uklonite oznaku') where old.prijavljeno is not null and new.prijavljeno is not null;
end;
create trigger primitak_kapitala_brisanje before delete on primitak_kapitala begin
  select raise(abort, 'KN003: JOPPD za taj dan označen je kao predan. Prvo uklonite oznaku') where old.prijavljeno is not null;
end;
