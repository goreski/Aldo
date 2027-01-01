create table rgfi (
  godina integer primary key,
  podaci text not null check (json_valid(podaci)),
  spremio_id text not null references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) strict;

create table rgfi_dokument (
  id text primary key,
  godina integer not null,
  vrsta text not null,
  dokument_id text not null references dokument,
  otisak text,
  dodao_id text not null references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  unique (godina, vrsta, dokument_id)
) strict;
create index rgfi_dokument_dokument on rgfi_dokument (dokument_id);

create table rgfi_predaja (
  id text primary key,
  godina integer not null,
  svrha text not null check (svrha in ('statistika', 'objava', 'oboje')),
  datum text not null check (datum is date(datum)),
  oznaka text,
  stanje text not null check (json_valid(stanje)),
  upisao_id text not null references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) strict;
create index rgfi_predaja_godina on rgfi_predaja (godina);
create trigger rgfi_predaja_bez_izmjene before update on rgfi_predaja begin
  select raise(abort, 'KN003: Zapis o predaji se ne mijenja. Uklonite ga i upišite novi'); end;
