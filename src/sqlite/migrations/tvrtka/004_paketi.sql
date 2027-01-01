alter table partner add column adresa text;
alter table partner add column postanski_broj text;
alter table partner add column mjesto text;
alter table partner add column drzava text not null default 'HR' check (length(drzava) = 2);
alter table partner add column email text;
alter table partner add column iban text;

create table dokument (
  id text primary key,
  naziv text not null check (trim(naziv) <> ''),
  sazetak text not null unique,
  datoteka text not null unique,
  velicina integer not null,
  dodao_id text not null references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) strict;

create table paket (
  id text primary key,
  naziv text not null check (trim(naziv) <> ''),
  program text check (trim(program) <> ''),
  napomena text,
  stanje text not null default 'priprema' check (stanje in ('priprema', 'predan', 'odobren', 'odbacen')),
  komentar text,
  predlozio_id text not null references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  odlucio_id text references korisnik,
  odluceno text,
  check ((stanje in ('odobren', 'odbacen')) = (odluceno is not null))
) strict;

create table prijedlog (
  paket_id text not null references paket,
  rb integer not null,
  vrsta text not null check (vrsta in ('konto', 'partner', 'temeljnica', 'saldo')),
  podaci text not null check (json_valid(podaci)),
  dokument_id text references dokument,
  izvor text,
  pitanje text,
  izostavljen integer not null default 0 check (izostavljen in (0, 1)),
  primary key (paket_id, rb)
) strict, without rowid;

create trigger prijedlog_dodaj before insert on prijedlog begin
  select raise(abort, 'KN003: Paket više nije u pripremi') where (select stanje from paket where id = new.paket_id) <> 'priprema'; end;
create trigger prijedlog_brisi before delete on prijedlog begin
  select raise(abort, 'KN003: Paket više nije u pripremi') where (select stanje from paket where id = old.paket_id) <> 'priprema'; end;
create trigger prijedlog_mijenjaj before update on prijedlog begin
  select raise(abort, 'KN003: O paketu je već odlučeno') where (select stanje from paket where id = old.paket_id) in ('odobren', 'odbacen');
  select raise(abort, 'KN003: Prijedlog se ne mijenja, nego se dodaje novi')
    where new.podaci <> old.podaci or new.vrsta <> old.vrsta or new.paket_id <> old.paket_id or new.rb <> old.rb;
end;
create trigger paket_mijenjaj before update on paket begin
  select raise(abort, 'KN003: O paketu je već odlučeno') where old.stanje in ('odobren', 'odbacen');
  select raise(abort, 'KN002: Paket mora odobriti osoba')
    where new.stanje = 'odobren' and not exists (select 1 from korisnik where id = new.odlucio_id and vrsta = 'osoba');
end;
create trigger paket_brisi before delete on paket begin
  select raise(abort, 'KN003: Paket se ne briše'); end;

alter table temeljnica add column paket_id text references paket;
alter table temeljnica add column dokument_id text references dokument;
alter table temeljnica add column izvor text;
create index temeljnica_paket on temeljnica (paket_id) where paket_id is not null;
