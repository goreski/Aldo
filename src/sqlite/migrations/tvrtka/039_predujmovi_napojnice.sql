alter table racun add column predujam integer not null default 0 check (predujam in (0, 1));
alter table racun add column placeno_predujmom integer not null default 0 check (placeno_predujmom >= 0);
create index racun_predujam on racun (partner_id) where predujam = 1 and ispravlja is null;

alter table artikl add column pnp integer not null default 0 check (pnp in (0, 1));
alter table artikl add column povratnih integer check (povratnih > 0);

drop trigger racun_prije;
create trigger racun_prije before insert on racun begin
  select raise(abort, 'KN006: Broj računa mora slijediti prethodni')
    where new.smjer = 'izlazni' and new.broj is not coalesce(
      (select max(broj) + 1 from racun where godina = cast(substr(new.datum, 1, 4) as integer) and prostor = new.prostor and uredaj = new.uredaj),
      (select json_extract(podaci, '$.prviBroj.broj') from postavke
        where json_extract(podaci, '$.prviBroj.godina') = cast(substr(new.datum, 1, 4) as integer)
          and json_extract(podaci, '$.prostor') = new.prostor and json_extract(podaci, '$.uredaj') = new.uredaj),
      1);
  select raise(abort, 'KN006: Datum računa ne može biti prije zadnjeg izdanog računa')
    where new.smjer = 'izlazni' and new.datum < (select max(datum) from racun
      where godina = cast(substr(new.datum, 1, 4) as integer) and prostor = new.prostor and uredaj = new.uredaj);
  select raise(abort, 'KN006: Vrijeme računa određuje baza')
    where new.kada is not strftime('%Y-%m-%dT%H:%M:%fZ', 'now');
  select raise(abort, 'KN008: Taj račun dobavljača već je upisan')
    where new.smjer = 'ulazni' and exists (
      select 1 from racun r where r.partner_id = new.partner_id and r.smjer = 'ulazni' and r.oznaka = new.oznaka
        and substr(r.datum, 1, 4) = substr(new.datum, 1, 4)
        and not exists (select 1 from temeljnica where storno_od = r.temeljnica_id));
  select raise(abort, 'KN004: Knjiženje ne odgovara računu')
    where (select sum(duguje - potrazuje) from stavka where temeljnica_id = new.temeljnica_id and partner_id = new.partner_id and veza = new.veza)
      is not (case new.smjer when 'izlazni' then new.ukupno - new.placeno_predujmom else -new.ukupno end);
  select raise(abort, 'KN005: Ispraviti se može samo postojeći račun istog partnera')
    where new.ispravlja is not null and not exists (
      select 1 from racun where id = new.ispravlja and smjer = new.smjer and partner_id = new.partner_id and veza = new.veza and ispravlja is null);
  select raise(abort, 'KN005: Ispravak je veći od preostalog iznosa računa')
    where new.ispravlja is not null and (
      select (r.ukupno > 0) <> (new.ukupno < 0)
        or r.ukupno * (r.ukupno + new.ukupno + coalesce((select sum(i.ukupno) from racun i where i.ispravlja = r.id
             and not exists (select 1 from temeljnica where storno_od = i.temeljnica_id)), 0)) < 0
      from racun r where r.id = new.ispravlja);
end;

alter table racun_fiskalni add column naknadno integer check (naknadno in (0, 1));

create table racun_napojnica (
  racun_id text not null references racun_fiskalni,
  redni integer not null check (redni > 0),
  iznos integer not null check (iznos >= 0),
  nacin text not null check (nacin in ('T', 'G', 'K', 'O')),
  temeljnica_id text unique references temeljnica,
  poslano text,
  pokusaja integer not null default 0,
  greska text,
  trajna integer not null default 0 check (trajna in (0, 1)),
  primary key (racun_id, redni)
) strict, without rowid;
create index racun_napojnica_ceka on racun_napojnica (racun_id) where poslano is null;

create trigger racun_napojnica_izmjena before update on racun_napojnica
  when new.racun_id <> old.racun_id or new.redni <> old.redni or new.iznos <> old.iznos or new.nacin <> old.nacin
    or new.temeljnica_id is not old.temeljnica_id or old.poslano is not null begin
  select raise(abort, 'KN003: Upisana napojnica ne mijenja se, nego se upisuje nova'); end;
create trigger racun_napojnica_brisanje before delete on racun_napojnica begin
  select raise(abort, 'KN003: Upisana napojnica ne mijenja se, nego se upisuje nova'); end;
create trigger racun_napojnica_storno before insert on temeljnica when new.storno_od is not null begin
  select raise(abort, 'KN005: Napojnica se mijenja na računu, a ne stornom temeljnice')
    where exists (select 1 from racun_napojnica where temeljnica_id = new.storno_od); end;
create trigger racun_napojnica_iznos before insert on ispravak_iznosa begin
  select raise(abort, 'KN005: Napojnica se mijenja na računu, a ne u temeljnici')
    where exists (select 1 from racun_napojnica where temeljnica_id = new.temeljnica_id); end;
