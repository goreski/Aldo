alter table partner add column rok_placanja integer check (rok_placanja between 0 and 365);

create table postavke (
  jedna integer primary key check (jedna = 1),
  podaci text not null check (json_valid(podaci))
) strict;

create table artikl (
  id text primary key,
  naziv text not null check (trim(naziv) <> ''),
  jm text not null,
  cijena integer not null,
  pdv text not null,
  kpd text,
  konto text references konto,
  aktivan integer not null default 1 check (aktivan in (0, 1))
) strict;

create table racun (
  id text primary key,
  smjer text not null check (smjer in ('izlazni', 'ulazni')),
  godina integer not null generated always as (cast(substr(datum, 1, 4) as integer)) stored,
  broj integer check (broj > 0),
  prostor text,
  uredaj text,
  oznaka text not null check (trim(oznaka) <> ''),
  veza text not null,
  datum text not null check (datum is date(datum)),
  datum_knjizenja text not null check (datum_knjizenja is date(datum_knjizenja)),
  dospijece text not null check (dospijece is date(dospijece)),
  partner_id text not null references partner,
  osnovica integer not null,
  pdv integer not null,
  ukupno integer not null check (ukupno <> 0),
  porezi text not null check (json_valid(porezi)),
  sadrzaj text not null check (json_valid(sadrzaj)),
  ispravlja text references racun,
  temeljnica_id text not null unique references temeljnica,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  check ((smjer = 'izlazni') = (broj is not null)),
  check ((broj is null) = (prostor is null) and (broj is null) = (uredaj is null)),
  unique (godina, prostor, uredaj, broj)
) strict;
create index racun_datum on racun (smjer, datum_knjizenja, broj);
create index racun_partner on racun (partner_id, oznaka);
create index racun_ispravlja on racun (ispravlja) where ispravlja is not null;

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
      is not (case new.smjer when 'izlazni' then new.ukupno else -new.ukupno end);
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

create trigger racun_bez_izmjene before update on racun begin
  select raise(abort, 'KN003: Izdani račun se ne mijenja'); end;
create trigger racun_bez_brisanja before delete on racun begin
  select raise(abort, 'KN003: Izdani račun se ne briše'); end;

create trigger racun_storno before insert on temeljnica when new.storno_od is not null begin
  select raise(abort, 'KN005: Izdani račun ispravlja se novim računom, a ne stornom temeljnice')
    where exists (select 1 from racun where temeljnica_id = new.storno_od and smjer = 'izlazni');
  select raise(abort, 'KN005: Račun ima ispravak, prvo stornirajte ispravak')
    where exists (select 1 from racun r join racun i on i.ispravlja = r.id where r.temeljnica_id = new.storno_od
      and not exists (select 1 from temeljnica where storno_od = i.temeljnica_id));
end;

create table prijedlog_novi (
  paket_id text not null references paket,
  rb integer not null,
  vrsta text not null check (vrsta in ('konto', 'partner', 'temeljnica', 'racun', 'saldo')),
  podaci text not null check (json_valid(podaci)),
  dokument_id text references dokument,
  izvor text,
  pitanje text,
  izostavljen integer not null default 0 check (izostavljen in (0, 1)),
  primary key (paket_id, rb)
) strict, without rowid;
insert into prijedlog_novi select * from prijedlog;
drop table prijedlog;
alter table prijedlog_novi rename to prijedlog;
create trigger prijedlog_dodaj before insert on prijedlog begin
  select raise(abort, 'KN003: Paket više nije u pripremi') where (select stanje from paket where id = new.paket_id) <> 'priprema'; end;
create trigger prijedlog_brisi before delete on prijedlog begin
  select raise(abort, 'KN003: Paket više nije u pripremi') where (select stanje from paket where id = old.paket_id) <> 'priprema'; end;
create trigger prijedlog_mijenjaj before update on prijedlog begin
  select raise(abort, 'KN003: O paketu je već odlučeno') where (select stanje from paket where id = old.paket_id) in ('odobren', 'odbacen');
  select raise(abort, 'KN003: Prijedlog se ne mijenja, nego se dodaje novi')
    where new.podaci <> old.podaci or new.vrsta <> old.vrsta or new.paket_id <> old.paket_id or new.rb <> old.rb;
end;
