alter table artikl add column zaliha integer not null default 0 check (zaliha in (0, 1));

create table skladiste (
  id text primary key,
  naziv text not null unique check (trim(naziv) <> ''),
  konto text not null references konto,
  konto_nabave text not null references konto,
  konto_troska text not null references konto,
  konto_manjka text not null references konto,
  konto_viska text not null references konto,
  check (konto <> konto_nabave)
) strict;

create table roba_dokument (
  redni integer primary key autoincrement,
  id text not null unique,
  vrsta text not null check (vrsta in ('pocetno', 'primka', 'izdatnica', 'premjestaj', 'inventura')),
  datum text not null check (datum is date(datum)),
  godina integer not null generated always as (cast(substr(datum, 1, 4) as integer)) stored,
  broj integer not null check (broj > 0),
  skladiste_id text not null references skladiste,
  u_skladiste_id text references skladiste,
  racun_id text references racun,
  podaci text not null check (json_valid(podaci)),
  temeljnica_id text unique references temeljnica,
  operater_id text not null references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  unique (vrsta, godina, broj),
  check ((vrsta = 'premjestaj') = (u_skladiste_id is not null) and u_skladiste_id is not skladiste_id)
) strict;
create index roba_dokument_racun on roba_dokument (racun_id) where racun_id is not null;

create table roba_stavka (
  dokument_id text not null references roba_dokument (id),
  rb integer not null,
  skladiste_id text not null references skladiste,
  artikl_id text not null references artikl,
  kolicina integer not null,
  vrijednost integer not null,
  primary key (dokument_id, rb)
) strict, without rowid;
create index roba_stavka_artikl on roba_stavka (artikl_id, skladiste_id);

create table roba_ponisteno (
  dokument_id text primary key references roba_dokument (id),
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) strict, without rowid;

create table roba_nacrt (
  id text primary key,
  podaci text not null check (json_valid(podaci)),
  predlozio_id text not null references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) strict;

create view roba_vrijedi as
  select s.*, d.redni, d.datum, d.vrsta, d.broj, d.godina, d.racun_id from roba_stavka s join roba_dokument d on d.id = s.dokument_id
  where not exists (select 1 from roba_ponisteno where dokument_id = d.id);

create trigger roba_dokument_prije before insert on roba_dokument begin
  select raise(abort, 'KN002: Dokument skladišta knjiži osoba s pristupom tvrtki') where not exists (select 1 from korisnik where id = new.operater_id and vrsta = 'osoba');
  select raise(abort, 'KN001: Razdoblje je zaključeno') where new.datum <= (select max(do_datuma) from zakljucenje);
  select raise(abort, 'KN006: Broj dokumenta mora slijediti prethodni')
    where new.broj <> coalesce((select max(broj) from roba_dokument where vrsta = new.vrsta and godina = cast(substr(new.datum, 1, 4) as integer)), 0) + 1;
  select raise(abort, 'KN004: Temeljnica nema isti datum kao dokument') where new.temeljnica_id is not null and (select datum from temeljnica where id = new.temeljnica_id) <> new.datum;
end;
create trigger roba_stavka_prije before insert on roba_stavka begin
  select raise(abort, 'KN004: Za isti artikl već postoji dokument s kasnijim datumom. Dokumenti skladišta upisuju se redom')
    where (select datum from roba_dokument where id = new.dokument_id) < (select max(datum) from roba_vrijedi where artikl_id = new.artikl_id and skladiste_id = new.skladiste_id);
end;
create trigger roba_stavka_poslije after insert on roba_stavka begin
  select raise(abort, 'KN004: Na skladištu nema toliko robe')
    where (select sum(kolicina) < 0 or sum(vrijednost) < 0 or (sum(kolicina) = 0 and sum(vrijednost) <> 0) from roba_vrijedi where artikl_id = new.artikl_id and skladiste_id = new.skladiste_id);
end;
create trigger roba_ponistavanje before insert on roba_ponisteno begin
  select raise(abort, 'KN005: Iza ovog dokumenta ima novijih za istu robu. Prvo poništite njih')
    where exists (select 1 from roba_vrijedi v join roba_stavka s on s.artikl_id = v.artikl_id and s.skladiste_id = v.skladiste_id
      where s.dokument_id = new.dokument_id and v.redni > (select redni from roba_dokument where id = new.dokument_id));
end;
create trigger roba_storno after insert on temeljnica when new.storno_od is not null begin
  insert into roba_ponisteno (dokument_id) select id from roba_dokument where temeljnica_id = new.storno_od;
end;
create trigger skladiste_izmjena before update on skladiste when new.konto <> old.konto and exists (select 1 from roba_vrijedi where skladiste_id = old.id) begin
  select raise(abort, 'KN003: Konto zalihe ne mijenja se dok na skladištu ima prometa');
end;
create trigger roba_dokument_bez_izmjene before update on roba_dokument begin select raise(abort, 'KN003: Dokument skladišta se ne mijenja'); end;
create trigger roba_dokument_bez_brisanja before delete on roba_dokument begin select raise(abort, 'KN003: Dokument skladišta se ne briše'); end;
create trigger roba_stavka_bez_izmjene before update on roba_stavka begin select raise(abort, 'KN003: Dokument skladišta se ne mijenja'); end;
create trigger roba_stavka_bez_brisanja before delete on roba_stavka begin select raise(abort, 'KN003: Dokument skladišta se ne briše'); end;
create trigger roba_ponisteno_bez_izmjene before update on roba_ponisteno begin select raise(abort, 'KN003: Poništeni dokument se ne mijenja'); end;
create trigger roba_ponisteno_bez_brisanja before delete on roba_ponisteno begin select raise(abort, 'KN003: Poništeni dokument se ne vraća'); end;
