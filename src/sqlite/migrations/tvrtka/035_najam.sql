create table najam (
  id text primary key,
  vrsta text not null check (vrsta in ('nekretnina', 'ugovor', 'primitak')),
  za_id text references najam,
  podaci text not null check (json_valid(podaci)),
  referenca text unique,
  predlozio_id text not null references korisnik,
  potvrdio_id text references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  check ((vrsta = 'nekretnina') = (za_id is null))
) strict;
create index najam_za on najam (za_id);

create trigger najam_upis before insert on najam begin
  select raise(abort, 'KN002: Podatke o najmu potvrđuje osoba') where new.potvrdio_id is not null and not exists (select 1 from korisnik where id = new.potvrdio_id and vrsta = 'osoba');
  select raise(abort, 'KN003: Prvo potvrdite nekretninu ili ugovor na koji se zapis odnosi') where new.potvrdio_id is not null and exists (select 1 from najam where id = new.za_id and potvrdio_id is null);
  select raise(abort, 'KN007: Nekretnina ili ugovor ne postoji') where new.vrsta <> 'nekretnina' and not exists (
    select 1 from najam where id = new.za_id and vrsta = case when new.vrsta = 'primitak' and json_extract(new.podaci, '$.vrsta') = 'najamnina' then 'ugovor' else 'nekretnina' end);
end;
create trigger najam_izmjena before update on najam begin
  select raise(abort, 'KN002: Podatke o najmu potvrđuje osoba') where new.potvrdio_id is not null and not exists (select 1 from korisnik where id = new.potvrdio_id and vrsta = 'osoba');
  select raise(abort, 'KN003: Potvrđen zapis mijenja samo osoba') where old.potvrdio_id is not null and new.potvrdio_id is null;
  select raise(abort, 'KN003: Prvo potvrdite nekretninu ili ugovor na koji se zapis odnosi') where new.potvrdio_id is not null and exists (select 1 from najam where id = new.za_id and potvrdio_id is null);
  select raise(abort, 'KN007: Nekretnina ili ugovor ne postoji') where new.vrsta <> 'nekretnina' and not exists (
    select 1 from najam where id = new.za_id and vrsta = case when new.vrsta = 'primitak' and json_extract(new.podaci, '$.vrsta') = 'najamnina' then 'ugovor' else 'nekretnina' end);
end;
create trigger najam_brisanje before delete on najam begin
  select raise(abort, 'KN003: Prvo obrišite ugovore i primitke koji pripadaju ovom zapisu') where exists (select 1 from najam where za_id = old.id);
end;
