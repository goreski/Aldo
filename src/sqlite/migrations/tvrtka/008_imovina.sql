create table sredstvo (
  id text primary key,
  inventarni_broj text not null unique check (trim(inventarni_broj) <> ''),
  podaci text not null check (json_valid(podaci)),
  predlozio_id text not null references korisnik,
  potvrdio_id text references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) strict;

create table imovina_knjizenje (
  id text primary key,
  vrsta text not null check (vrsta in ('amortizacija', 'izlaz')),
  mjesec text not null check (mjesec || '-01' is date(mjesec || '-01')),
  podaci text not null default '{}' check (json_valid(podaci)),
  temeljnica_id text not null unique references temeljnica
) strict;

create table imovina_stavka (
  knjizenje_id text not null references imovina_knjizenje,
  sredstvo_id text not null references sredstvo,
  od text,
  do text not null,
  iznos integer not null check (iznos >= 0 and (iznos = 0) = (od is null)),
  nepriznato integer not null check (nepriznato between 0 and iznos),
  primary key (knjizenje_id, sredstvo_id),
  check (od <= do)
) strict, without rowid;
create index imovina_stavka_sredstvo on imovina_stavka (sredstvo_id);

create view imovina_vrijedi as
  select s.*, k.vrsta, k.mjesec, k.podaci, k.temeljnica_id from imovina_stavka s join imovina_knjizenje k on k.id = s.knjizenje_id
  where not exists (select 1 from temeljnica where storno_od = k.temeljnica_id);

create trigger sredstvo_potvrda before insert on sredstvo when new.potvrdio_id is not null begin
  select raise(abort, 'KN002: Sredstvo mora potvrditi osoba s pristupom tvrtki') where not exists (select 1 from korisnik where id = new.potvrdio_id and vrsta = 'osoba');
end;
create trigger sredstvo_izmjena before update on sredstvo begin
  select raise(abort, 'KN002: Sredstvo mora potvrditi osoba s pristupom tvrtki')
    where new.potvrdio_id is not old.potvrdio_id and not exists (select 1 from korisnik where id = new.potvrdio_id and vrsta = 'osoba');
  select raise(abort, 'KN003: Nakon knjiženja se vrijednost, početak uporabe i konta sredstva ne mijenjaju. Prvo stornirajte obračune')
    where exists (select 1 from imovina_vrijedi where sredstvo_id = old.id)
      and exists (select 1 from json_each('["nabavna","datumNabave","datumUporabe","ranijeOtpisano","ranijeDo","konto","kontoIspravka"]') p
        where json_extract(old.podaci, '$.' || p.value) is not json_extract(new.podaci, '$.' || p.value));
end;
create trigger imovina_stavka_prije before insert on imovina_stavka begin
  select raise(abort, 'KN004: Sredstvo još nije potvrđeno') where (select potvrdio_id from sredstvo where id = new.sredstvo_id) is null;
  select raise(abort, 'KN004: Sredstvo više nije u uporabi') where exists (select 1 from imovina_vrijedi where sredstvo_id = new.sredstvo_id and vrsta = 'izlaz');
  select raise(abort, 'KN008: Amortizacija za te mjesece već je proknjižena. Osvježite prikaz')
    where exists (select 1 from imovina_vrijedi where sredstvo_id = new.sredstvo_id and do >= coalesce(new.od, new.do || 'x'));
end;
create trigger imovina_storno before insert on temeljnica when new.storno_od is not null begin
  select raise(abort, 'KN005: Prvo stornirajte kasnija knjiženja iste imovine')
    where exists (
      select 1 from imovina_knjizenje k join imovina_stavka s on s.knjizenje_id = k.id join imovina_vrijedi v on v.sredstvo_id = s.sredstvo_id and v.knjizenje_id <> k.id
      where k.temeljnica_id = new.storno_od and (v.do > s.do or v.vrsta = 'izlaz'));
end;
create trigger imovina_knjizenje_bez_izmjene before update on imovina_knjizenje begin select raise(abort, 'KN003: Proknjiženo se ne mijenja, koristite storno'); end;
create trigger imovina_knjizenje_bez_brisanja before delete on imovina_knjizenje begin select raise(abort, 'KN003: Proknjiženo se ne briše, koristite storno'); end;
create trigger imovina_stavka_bez_izmjene before update on imovina_stavka begin select raise(abort, 'KN003: Proknjiženo se ne mijenja, koristite storno'); end;
create trigger imovina_stavka_bez_brisanja before delete on imovina_stavka begin select raise(abort, 'KN003: Proknjiženo se ne briše, koristite storno'); end;
