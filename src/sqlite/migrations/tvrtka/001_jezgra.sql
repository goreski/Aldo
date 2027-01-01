create table tvrtka (
  jedna integer primary key check (jedna = 1),
  id text not null,
  naziv text not null check (trim(naziv) <> ''),
  oib text check (length(oib) = 11 and oib not glob '*[^0-9]*')
) strict;

create table korisnik (
  id text primary key,
  ime text not null check (trim(ime) <> ''),
  vrsta text not null check (vrsta in ('osoba', 'agent'))
) strict;

create table konto (
  broj text primary key check (length(broj) between 3 and 8 and broj not glob '*[^0-9]*'),
  naziv text not null
) strict;

create table partner (
  id text primary key,
  naziv text not null,
  oib text check (length(oib) = 11 and oib not glob '*[^0-9]*'),
  strani_porezni_broj text
) strict;

create table zakljucenje (
  do_datuma text primary key check (do_datuma is date(do_datuma)),
  zakljucio_id text not null references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) strict;

create table temeljnica (
  id text primary key,
  godina integer not null generated always as (cast(substr(datum, 1, 4) as integer)) stored,
  broj integer not null,
  datum text not null check (datum is date(datum)),
  opis text not null check (trim(opis) <> ''),
  vrsta_isprave text,
  isprava text not null check (trim(isprava) <> ''),
  predlozio_id text not null references korisnik,
  odobrio_id text not null references korisnik,
  storno_od text unique references temeljnica,
  uvoz text check (trim(uvoz) <> ''),
  izvorni_broj text,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  unique (godina, broj),
  check (izvorni_broj is null or uvoz is not null)
) strict;

create table stavka (
  temeljnica_id text not null references temeljnica deferrable initially deferred,
  rb integer not null check (rb > 0),
  datum text not null,
  konto text not null references konto,
  duguje integer not null default 0 check (abs(duguje) < 100000000000000),
  potrazuje integer not null default 0 check (abs(potrazuje) < 100000000000000),
  partner_id text references partner,
  veza text,
  razlog text,
  primary key (temeljnica_id, rb),
  check ((duguje = 0) <> (potrazuje = 0))
) strict, without rowid;
create index stavka_datum on stavka (datum, konto, duguje, potrazuje);
create index stavka_konto on stavka (konto, datum, duguje, potrazuje);
create index stavka_veza on stavka (partner_id, veza) where veza is not null;

create trigger stavka_prije before insert on stavka begin
  select raise(abort, 'KN003: Proknjižena temeljnica ne može dobiti nove stavke')
    where exists (select 1 from temeljnica where id = new.temeljnica_id);
end;

create trigger temeljnica_prije before insert on temeljnica begin
  select raise(abort, 'KN003: Temeljnica već postoji')
    where exists (select 1 from temeljnica where id = new.id);
  select raise(abort, 'KN006: Broj temeljnice mora slijediti prethodni')
    where new.broj is not (select coalesce(max(broj), 0) + 1 from temeljnica
                           where godina = cast(substr(new.datum, 1, 4) as integer));
  select raise(abort, 'KN006: Vrijeme knjiženja određuje baza')
    where new.kada is not strftime('%Y-%m-%dT%H:%M:%fZ', 'now');
  select raise(abort, 'KN001: Razdoblje je zaključeno')
    where new.datum <= (select max(do_datuma) from zakljucenje);
  select raise(abort, 'KN002: Temeljnicu mora odobriti osoba s pristupom tvrtki')
    where not exists (select 1 from korisnik where id = new.odobrio_id and vrsta = 'osoba');
  select raise(abort, 'KN002: Predlagatelj nema pristup tvrtki')
    where not exists (select 1 from korisnik where id = new.predlozio_id);

  select raise(abort, 'KN004: Temeljnica mora imati barem dvije stavke')
    where (select count(*) from stavka where temeljnica_id = new.id) < 2;
  select raise(abort, 'KN004: Duguje i potražuje nisu jednaki')
    where (select sum(duguje) - sum(potrazuje) from stavka where temeljnica_id = new.id) <> 0;
  select raise(abort, 'KN004: Datum stavke i temeljnice se razlikuje')
    where exists (select 1 from stavka where temeljnica_id = new.id and datum <> new.datum);
  select raise(abort, 'KN004: Negativan iznos dopušten je samo u stornu i uvozu')
    where new.storno_od is null and new.uvoz is null
      and exists (select 1 from stavka where temeljnica_id = new.id and (duguje < 0 or potrazuje < 0));

  select raise(abort, 'KN005: Temeljnica je već stornirana')
    where exists (select 1 from temeljnica where storno_od = new.storno_od);
  select raise(abort, 'KN005: Storno se ne može stornirati')
    where exists (select 1 from temeljnica where id = new.storno_od and storno_od is not null);
  select raise(abort, 'KN005: Storno mora točno poništiti izvornu temeljnicu')
    where new.storno_od is not null and (
      exists (select rb, konto, -duguje, -potrazuje, partner_id, veza from stavka where temeljnica_id = new.storno_od
              except select rb, konto, duguje, potrazuje, partner_id, veza from stavka where temeljnica_id = new.id)
      or exists (select rb, konto, duguje, potrazuje, partner_id, veza from stavka where temeljnica_id = new.id
              except select rb, konto, -duguje, -potrazuje, partner_id, veza from stavka where temeljnica_id = new.storno_od));
end;

create trigger zakljucenje_prije before insert on zakljucenje begin
  select raise(abort, 'KN001: Razdoblje je već zaključeno')
    where new.do_datuma <= (select max(do_datuma) from zakljucenje);
  select raise(abort, 'KN006: Vrijeme zaključenja određuje baza')
    where new.kada is not strftime('%Y-%m-%dT%H:%M:%fZ', 'now');
  select raise(abort, 'KN002: Razdoblje mora zaključiti osoba s pristupom tvrtki')
    where not exists (select 1 from korisnik where id = new.zakljucio_id and vrsta = 'osoba');
end;

create trigger temeljnica_bez_izmjene before update on temeljnica begin
  select raise(abort, 'KN003: Proknjiženo se ne mijenja, koristite storno'); end;
create trigger temeljnica_bez_brisanja before delete on temeljnica begin
  select raise(abort, 'KN003: Proknjiženo se ne briše, koristite storno'); end;
create trigger stavka_bez_izmjene before update on stavka begin
  select raise(abort, 'KN003: Proknjiženo se ne mijenja, koristite storno'); end;
create trigger stavka_bez_brisanja before delete on stavka begin
  select raise(abort, 'KN003: Proknjiženo se ne briše, koristite storno'); end;
create trigger zakljucenje_bez_izmjene before update on zakljucenje begin
  select raise(abort, 'KN003: Zaključenje se ne mijenja'); end;
create trigger zakljucenje_bez_brisanja before delete on zakljucenje begin
  select raise(abort, 'KN003: Zaključenje se ne briše'); end;
create trigger korisnik_bez_izmjene before update on korisnik begin
  select raise(abort, 'KN003: Zapis o korisniku se ne mijenja'); end;
create trigger korisnik_bez_brisanja before delete on korisnik begin
  select raise(abort, 'KN003: Zapis o korisniku se ne briše'); end;
