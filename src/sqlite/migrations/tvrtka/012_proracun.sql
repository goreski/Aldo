create table proracunska_oznaka (
  vrsta text not null check (vrsta in ('izvor', 'aktivnost')),
  sifra text not null check (trim(sifra) <> ''),
  naziv text not null check (trim(naziv) <> ''),
  primary key (vrsta, sifra)
) strict, without rowid;

create table raspored_pravilo (
  konto text primary key check (konto not glob '*[^0-9]*'),
  izvor text not null,
  aktivnost text not null
) strict, without rowid;

create table raspored (
  temeljnica_id text not null,
  rb integer not null,
  dijelovi text not null check (json_valid(dijelovi)),
  predlozio_id text not null references korisnik,
  potvrdio_id text references korisnik,
  primary key (temeljnica_id, rb),
  foreign key (temeljnica_id, rb) references stavka (temeljnica_id, rb)
) strict, without rowid;

create table financijski_plan (
  id text primary key,
  godina integer not null check (godina between 2000 and 2100),
  verzija integer check (verzija > 0),
  naziv text not null check (trim(naziv) <> ''),
  redovi text not null check (json_valid(redovi)),
  predlozio_id text not null references korisnik,
  odobrio_id text references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  unique (godina, verzija),
  check ((verzija is null) = (odobrio_id is null))
) strict;

create trigger raspored_upis before insert on raspored begin
  select raise(abort, 'KN002: Raspored potvrđuje osoba') where new.potvrdio_id is not null and not exists (select 1 from korisnik where id = new.potvrdio_id and vrsta = 'osoba');
  select raise(abort, 'KN003: Potvrđeni raspored mijenja samo osoba') where new.potvrdio_id is null and exists (select 1 from raspored where temeljnica_id = new.temeljnica_id and rb = new.rb and potvrdio_id is not null);
  select raise(abort, 'KN001: Razdoblje je zaključeno') where (select datum from stavka where temeljnica_id = new.temeljnica_id and rb = new.rb) <= (select max(do_datuma) from zakljucenje);
  select raise(abort, 'KN004: Storno slijedi raspored izvorne temeljnice') where exists (select 1 from temeljnica where id = new.temeljnica_id and storno_od is not null);
  select raise(abort, 'KN004: Zbroj dijelova ne odgovara stavci')
    where (select sum(json_extract(value, '$.iznos')) from json_each(new.dijelovi)) is not (select duguje - potrazuje from stavka where temeljnica_id = new.temeljnica_id and rb = new.rb);
end;
create trigger raspored_bez_izmjene before update on raspored begin select raise(abort, 'KN003: Raspored se zamjenjuje novim'); end;
create trigger plan_potvrda before update on financijski_plan begin
  select raise(abort, 'KN003: Doneseni plan se ne mijenja. Napravite izmjenu plana') where old.verzija is not null;
  select raise(abort, 'KN002: Plan donosi osoba') where new.odobrio_id is not null and not exists (select 1 from korisnik where id = new.odobrio_id and vrsta = 'osoba');
end;
create trigger plan_upis before insert on financijski_plan when new.verzija is not null begin select raise(abort, 'KN003: Plan se prvo upisuje kao prijedlog'); end;
create trigger plan_brisanje before delete on financijski_plan when old.verzija is not null begin select raise(abort, 'KN003: Doneseni plan se ne briše'); end;
