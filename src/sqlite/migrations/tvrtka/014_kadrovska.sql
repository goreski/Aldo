create table kadrovski_podaci (
  radnik_id text primary key references radnik on delete cascade,
  podaci text not null check (json_valid(podaci))
) strict;

create table odsutnost (
  id text primary key,
  radnik_id text not null references radnik,
  vrsta text not null check (vrsta <> ''),
  od text not null check (od is date(od)),
  do text not null check (do is date(do)),
  napomena text,
  predlozio_id text not null references korisnik,
  potvrdio_id text references korisnik,
  check (do >= od)
) strict;
create index odsutnost_radnik on odsutnost (radnik_id, od);

create table radni_dan (
  radnik_id text not null references radnik,
  dan text not null check (dan is date(dan)),
  podaci text not null check (json_valid(podaci)),
  upisao_id text not null references korisnik,
  primary key (radnik_id, dan)
) strict, without rowid;

create table radni_mjesec (
  radnik_id text not null references radnik,
  mjesec text not null check (mjesec || '-01' is date(mjesec || '-01')),
  dani text not null check (json_valid(dani)),
  potvrdio_id text not null references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  primary key (radnik_id, mjesec)
) strict, without rowid;

create trigger odsutnost_upis before insert on odsutnost begin
  select raise(abort, 'KN002: Odsutnost potvrđuje osoba') where new.potvrdio_id is not null and not exists (select 1 from korisnik where id = new.potvrdio_id and vrsta = 'osoba');
  select raise(abort, 'KN008: Radnik u to vrijeme već ima upisanu odsutnost') where exists (select 1 from odsutnost where radnik_id = new.radnik_id and od <= new.do and do >= new.od);
  select raise(abort, 'KN003: Evidencija radnog vremena za taj je mjesec potvrđena. Prvo je otvorite')
    where new.potvrdio_id is not null and exists (select 1 from radni_mjesec where radnik_id = new.radnik_id and mjesec between substr(new.od, 1, 7) and substr(new.do, 1, 7));
end;
create trigger odsutnost_potvrda before update on odsutnost begin
  select raise(abort, 'KN003: Odsutnost se ne mijenja. Obrišite je i upišite novu') where old.potvrdio_id is not null or new.radnik_id <> old.radnik_id or new.od <> old.od or new.do <> old.do or new.vrsta <> old.vrsta;
  select raise(abort, 'KN002: Odsutnost potvrđuje osoba') where not exists (select 1 from korisnik where id = new.potvrdio_id and vrsta = 'osoba');
  select raise(abort, 'KN003: Evidencija radnog vremena za taj je mjesec potvrđena. Prvo je otvorite')
    where exists (select 1 from radni_mjesec where radnik_id = new.radnik_id and mjesec between substr(new.od, 1, 7) and substr(new.do, 1, 7));
end;
create trigger odsutnost_brisanje before delete on odsutnost when old.potvrdio_id is not null begin
  select raise(abort, 'KN003: Evidencija radnog vremena za taj je mjesec potvrđena. Prvo je otvorite')
    where exists (select 1 from radni_mjesec where radnik_id = old.radnik_id and mjesec between substr(old.od, 1, 7) and substr(old.do, 1, 7));
end;
create trigger radni_dan_upis before insert on radni_dan begin
  select raise(abort, 'KN003: Evidencija radnog vremena za taj je mjesec potvrđena. Prvo je otvorite') where exists (select 1 from radni_mjesec where radnik_id = new.radnik_id and mjesec = substr(new.dan, 1, 7));
end;
create trigger radni_dan_bez_izmjene before update on radni_dan begin select raise(abort, 'KN003: Dan se zamjenjuje novim upisom'); end;
create trigger radni_dan_brisanje before delete on radni_dan begin
  select raise(abort, 'KN003: Evidencija radnog vremena za taj je mjesec potvrđena. Prvo je otvorite') where exists (select 1 from radni_mjesec where radnik_id = old.radnik_id and mjesec = substr(old.dan, 1, 7));
end;
create trigger radni_mjesec_potvrda before insert on radni_mjesec begin
  select raise(abort, 'KN002: Evidenciju potvrđuje osoba') where not exists (select 1 from korisnik where id = new.potvrdio_id and vrsta = 'osoba');
  select raise(abort, 'KN008: Evidencija za taj je mjesec već potvrđena') where exists (select 1 from radni_mjesec where radnik_id = new.radnik_id and mjesec = new.mjesec);
end;
create trigger radni_mjesec_bez_izmjene before update on radni_mjesec begin select raise(abort, 'KN003: Potvrđena evidencija se ne mijenja. Prvo je otvorite'); end;
