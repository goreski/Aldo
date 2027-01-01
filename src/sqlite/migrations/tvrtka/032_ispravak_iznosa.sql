create table ispravak_iznosa (
  id text primary key,
  temeljnica_id text not null references temeljnica,
  redni integer not null check (redni > 0),
  razlog text not null check (trim(razlog) <> ''),
  ispravio_id text not null references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  unique (temeljnica_id, redni)
) strict;

create table ispravak_iznosa_stavka (
  ispravak_id text not null references ispravak_iznosa deferrable initially deferred,
  rb integer not null,
  prije_duguje integer not null,
  prije_potrazuje integer not null,
  duguje integer not null check (duguje >= 0 and duguje < 100000000000000),
  potrazuje integer not null check (potrazuje >= 0 and potrazuje < 100000000000000),
  primary key (ispravak_id, rb),
  check ((duguje = 0) <> (potrazuje = 0)),
  check (duguje <> prije_duguje or potrazuje <> prije_potrazuje)
) strict, without rowid;

create trigger ispravak_iznosa_stavka_prije before insert on ispravak_iznosa_stavka begin
  select raise(abort, 'KN003: Zapis o ispravku se ne mijenja')
    where exists (select 1 from ispravak_iznosa where id = new.ispravak_id)
       or exists (select 1 from ispravak_iznosa_stavka where ispravak_id = new.ispravak_id and rb = new.rb);
end;

create trigger ispravak_iznosa_prije before insert on ispravak_iznosa begin
  select raise(abort, 'KN003: Zapis o ispravku se ne mijenja')
    where exists (select 1 from ispravak_iznosa where id = new.id);
  select raise(abort, 'KN007: Temeljnica ne postoji')
    where not exists (select 1 from temeljnica where id = new.temeljnica_id);
  select raise(abort, 'KN009: Temeljnica se u međuvremenu promijenila. Osvježite prikaz')
    where new.redni is not (select coalesce(max(redni), 0) + 1 from ispravak_iznosa where temeljnica_id = new.temeljnica_id);
  select raise(abort, 'KN006: Vrijeme ispravka određuje baza')
    where new.kada is not strftime('%Y-%m-%dT%H:%M:%fZ', 'now');
  select raise(abort, 'KN001: Razdoblje je zaključeno')
    where (select datum from temeljnica where id = new.temeljnica_id) <= (select max(do_datuma) from zakljucenje);
  select raise(abort, 'KN002: Ispravak mora odobriti osoba s pristupom tvrtki')
    where not exists (select 1 from korisnik where id = new.ispravio_id and vrsta = 'osoba');
  select raise(abort, 'KN005: Storno se ne može ispraviti')
    where exists (select 1 from temeljnica where id = new.temeljnica_id and storno_od is not null);
  select raise(abort, 'KN005: Temeljnica je već stornirana')
    where exists (select 1 from temeljnica where storno_od = new.temeljnica_id);
  select raise(abort, 'KN005: Temeljnica je nastala na drugom ekranu, pa se ispravlja ondje')
    where exists (select 1 from racun where temeljnica_id = new.temeljnica_id) or exists (select 1 from pdv_prijava where temeljnica_id = new.temeljnica_id)
       or exists (select 1 from izvod_temeljnica where temeljnica_id = new.temeljnica_id) or exists (select 1 from nalog where temeljnica_id = new.temeljnica_id)
       or exists (select 1 from imovina_knjizenje where temeljnica_id = new.temeljnica_id) or exists (select 1 from placa where temeljnica_id = new.temeljnica_id)
       or exists (select 1 from roba_dokument where temeljnica_id = new.temeljnica_id) or exists (select 1 from putni_nalog where temeljnica_id = new.temeljnica_id)
       or exists (select 1 from isplata where temeljnica_id = new.temeljnica_id);
  select raise(abort, 'KN005: Temeljnica je povezana s proknjiženim izvodom, pa se iznosi ne mogu mijenjati')
    where exists (select 1 from izvod_stavka s join izvod i on i.id = s.izvod_id where i.proknjizeno is not null and json_extract(s.raspored, '$.temeljnica.id') = new.temeljnica_id);
  select raise(abort, 'KN004: Nijedan iznos nije promijenjen')
    where not exists (select 1 from ispravak_iznosa_stavka where ispravak_id = new.id);
  select raise(abort, 'KN009: Temeljnica se u međuvremenu promijenila. Osvježite prikaz')
    where exists (select 1 from ispravak_iznosa_stavka i where i.ispravak_id = new.id
      and not exists (select 1 from stavka s where s.temeljnica_id = new.temeljnica_id and s.rb = i.rb and s.duguje = i.prije_duguje and s.potrazuje = i.prije_potrazuje));
  select raise(abort, 'KN004: Duguje i potražuje nisu jednaki')
    where (select sum(duguje - potrazuje - prije_duguje + prije_potrazuje) from ispravak_iznosa_stavka where ispravak_id = new.id) <> 0;
end;

drop trigger stavka_bez_izmjene;
create trigger stavka_bez_izmjene before update on stavka begin
  select raise(abort, 'KN003: Proknjiženo se ne mijenja, koristite storno')
    where (old.temeljnica_id, old.rb, old.datum, old.konto, old.partner_id, old.veza, old.razlog, old.datum_racuna, old.dospijece)
       is not (new.temeljnica_id, new.rb, new.datum, new.konto, new.partner_id, new.veza, new.razlog, new.datum_racuna, new.dospijece)
       or not exists (select 1 from ispravak_iznosa_stavka i
         where i.ispravak_id = (select id from ispravak_iznosa where temeljnica_id = old.temeljnica_id order by redni desc limit 1) and i.rb = old.rb
           and i.prije_duguje = old.duguje and i.prije_potrazuje = old.potrazuje and i.duguje = new.duguje and i.potrazuje = new.potrazuje);
end;

create trigger ispravak_iznosa_poslije after insert on ispravak_iznosa begin
  update stavka set
      duguje = (select duguje from ispravak_iznosa_stavka where ispravak_id = new.id and rb = stavka.rb),
      potrazuje = (select potrazuje from ispravak_iznosa_stavka where ispravak_id = new.id and rb = stavka.rb)
    where temeljnica_id = new.temeljnica_id and rb in (select rb from ispravak_iznosa_stavka where ispravak_id = new.id);
  delete from raspored where temeljnica_id = new.temeljnica_id and rb in (select rb from ispravak_iznosa_stavka where ispravak_id = new.id);
  update izvod_stavka set raspored = null where json_extract(raspored, '$.temeljnica.id') = new.temeljnica_id;
end;

create trigger ispravak_iznosa_bez_izmjene before update on ispravak_iznosa begin
  select raise(abort, 'KN003: Zapis o ispravku se ne mijenja'); end;
create trigger ispravak_iznosa_bez_brisanja before delete on ispravak_iznosa begin
  select raise(abort, 'KN003: Zapis o ispravku se ne briše'); end;
create trigger ispravak_iznosa_stavka_bez_izmjene before update on ispravak_iznosa_stavka begin
  select raise(abort, 'KN003: Zapis o ispravku se ne mijenja'); end;
create trigger ispravak_iznosa_stavka_bez_brisanja before delete on ispravak_iznosa_stavka begin
  select raise(abort, 'KN003: Zapis o ispravku se ne briše'); end;
