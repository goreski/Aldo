create table radnik (
  id text primary key,
  sifra text not null unique check (trim(sifra) <> ''),
  podaci text not null check (json_valid(podaci)),
  predlozio_id text not null references korisnik,
  potvrdio_id text references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) strict;

create table place_postavke (
  id integer primary key check (id = 1),
  podaci text not null check (json_valid(podaci))
) strict;

create table placa (
  id text primary key,
  mjesec text not null check (mjesec || '-01' is date(mjesec || '-01')),
  datum_isplate text not null check (datum_isplate is date(datum_isplate)),
  ulaz text not null check (json_valid(ulaz)),
  predlozio_id text not null references korisnik,
  redovi text check (json_valid(redovi)),
  temeljnica_id text unique references temeljnica,
  check ((redovi is null) = (temeljnica_id is null))
) strict;
create unique index placa_nacrt on placa (mjesec) where temeljnica_id is null;

create view placa_vrijedi as
  select * from placa where temeljnica_id is not null and not exists (select 1 from temeljnica where storno_od = placa.temeljnica_id);

create trigger radnik_potvrda before insert on radnik when new.potvrdio_id is not null begin
  select raise(abort, 'KN002: Radnika mora potvrditi osoba s pristupom tvrtki') where not exists (select 1 from korisnik where id = new.potvrdio_id and vrsta = 'osoba');
end;
create trigger radnik_izmjena before update of potvrdio_id on radnik when new.potvrdio_id is not old.potvrdio_id begin
  select raise(abort, 'KN002: Radnika mora potvrditi osoba s pristupom tvrtki') where not exists (select 1 from korisnik where id = new.potvrdio_id and vrsta = 'osoba');
end;
create trigger placa_nova before insert on placa when new.temeljnica_id is not null begin
  select raise(abort, 'KN004: Obračun se prvo sprema kao nacrt');
end;
create trigger placa_nacrt_za_mjesec before insert on placa begin
  select raise(abort, 'KN008: Plaća za taj mjesec već je proknjižena. Za ispravak prvo stornirajte njezinu temeljnicu') where exists (select 1 from placa_vrijedi where mjesec = new.mjesec);
end;
create trigger placa_izmjena before update on placa begin
  select raise(abort, 'KN003: Proknjiženo se ne mijenja, koristite storno') where old.temeljnica_id is not null;
  select raise(abort, 'KN008: Plaća za taj mjesec već je proknjižena') where exists (select 1 from placa_vrijedi where mjesec = new.mjesec and id <> old.id);
  select raise(abort, 'KN004: U obračunu je radnik koji nije potvrđen')
    where new.redovi is not null and exists (select 1 from json_each(new.redovi) r where not exists (select 1 from radnik where id = json_extract(r.value, '$.radnikId') and potvrdio_id is not null));
end;
create trigger placa_bez_brisanja before delete on placa when old.temeljnica_id is not null begin select raise(abort, 'KN003: Proknjiženo se ne briše, koristite storno'); end;
