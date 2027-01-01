alter table tvrtka add column obrisana text;

alter table korisnik add column eposta text;
alter table korisnik add column eposta_promijenjena text;

create table posta (
  jedan integer primary key check (jedan = 1),
  postavke text check (json_valid(postavke)),
  promijenjena text
) strict;

create table brisanje (
  id integer primary key,
  kada text not null,
  radnja text not null check (radnja in ('obrisan', 'vracen', 'trajno')),
  tvrtka_id text not null,
  naziv text not null,
  oib text,
  korisnik_id text not null references korisnik,
  ime text not null,
  arhiva text
) strict;
create trigger brisanje_bez_izmjene before update on brisanje begin select raise(abort, 'KN003: Zapis o brisanju se ne mijenja'); end;
create trigger brisanje_bez_brisanja before delete on brisanje begin select raise(abort, 'KN003: Zapis o brisanju se ne briše'); end;
