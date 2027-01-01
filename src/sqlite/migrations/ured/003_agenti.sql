create table pristup_novi (
  korisnik_id text not null references korisnik,
  tvrtka_id text not null references tvrtka,
  razina text not null check (razina in ('cita', 'predlaze', 'knjizi')),
  primary key (korisnik_id, tvrtka_id)
) strict, without rowid;
insert into pristup_novi select korisnik_id, tvrtka_id, razina from pristup;
drop table pristup;
alter table pristup_novi rename to pristup;

create table kljuc (
  id text primary key,
  otisak text not null unique,
  korisnik_id text not null references korisnik,
  stvoren text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  koristen text,
  opozvan text
) strict;

create table trag (
  id integer primary key,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  korisnik_id text not null references korisnik,
  tvrtka_id text,
  radnja text not null,
  ulaz text not null,
  greska text
) strict;
create index trag_korisnik on trag (korisnik_id, id);
create trigger trag_bez_izmjene before update on trag begin select raise(abort, 'KN003: Trag se ne mijenja'); end;
create trigger trag_bez_brisanja before delete on trag begin select raise(abort, 'KN003: Trag se ne briše'); end;
