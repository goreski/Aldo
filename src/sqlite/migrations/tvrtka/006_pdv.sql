alter table racun add column datum_pdv text check (datum_pdv is date(datum_pdv));
alter table racun add column po_naplati integer not null default 0 check (po_naplati in (0, 1));

drop trigger racun_bez_izmjene;
update racun set
  datum_pdv = case when smjer = 'ulazni' then datum_knjizenja when ispravlja is null then coalesce(json_extract(sadrzaj, '$.datumIsporuke'), datum) else datum end,
  po_naplati = case smjer when 'izlazni' then coalesce(json_extract(sadrzaj, '$.izdavatelj.poNaplati'), 0)
    else coalesce((select json_extract(podaci, '$.uSustavuPdv') and json_extract(podaci, '$.poNaplati') from postavke), 0) end;
create trigger racun_bez_izmjene before update on racun begin
  select raise(abort, 'KN003: Izdani račun se ne mijenja'); end;
create trigger racun_datum_pdv before insert on racun when new.datum_pdv is null begin
  select raise(abort, 'KN004: Račun mora imati datum za PDV'); end;
create index racun_pdv on racun (datum_pdv);
create index racun_veza on racun (partner_id, veza);

create table pdv_rucno (
  razdoblje text primary key,
  podaci text not null check (json_valid(podaci)),
  izmijenio_id text not null references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) strict;

create table pdv_prijava (
  id text primary key,
  razdoblje text not null,
  verzija integer not null check (verzija > 0),
  od text not null check (od is date(od)),
  do text not null check (do is date(do) and do > od),
  podaci text not null check (json_valid(podaci)),
  temeljnica_id text unique references temeljnica,
  odobrio_id text not null references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  unique (razdoblje, verzija)
) strict;

create trigger pdv_prijava_prije before insert on pdv_prijava begin
  select raise(abort, 'KN008: Prijavu je u međuvremenu zaključio netko drugi. Osvježite prikaz')
    where new.verzija is not (select coalesce(max(verzija), 0) + 1 from pdv_prijava where razdoblje = new.razdoblje);
  select raise(abort, 'KN008: Dio tog razdoblja već je u drugoj prijavi')
    where exists (select 1 from pdv_prijava where razdoblje <> new.razdoblje and od <= new.do and do >= new.od);
  select raise(abort, 'KN002: Prijavu mora zaključiti osoba s pristupom tvrtki')
    where not exists (select 1 from korisnik where id = new.odobrio_id and vrsta = 'osoba');
  select raise(abort, 'KN006: Vrijeme zaključenja određuje baza')
    where new.kada is not strftime('%Y-%m-%dT%H:%M:%fZ', 'now');
end;
create trigger pdv_prijava_bez_izmjene before update on pdv_prijava begin
  select raise(abort, 'KN003: Zaključena prijava se ne mijenja'); end;
create trigger pdv_prijava_bez_brisanja before delete on pdv_prijava begin
  select raise(abort, 'KN003: Zaključena prijava se ne briše'); end;
create trigger pdv_prijava_storno before insert on temeljnica when new.storno_od is not null begin
  select raise(abort, 'KN005: Obračun PDV-a ispravlja se ispravkom prijave, a ne stornom temeljnice')
    where exists (select 1 from pdv_prijava where temeljnica_id = new.storno_od);
end;
