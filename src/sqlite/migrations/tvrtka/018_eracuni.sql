create table racun_eracun (
  racun_id text primary key references racun,
  okolina text not null check (okolina in ('test', 'produkcija')),
  operater_oib text not null,
  posrednik text,
  vanjski_id text,
  xml text,
  stanje text not null default 'ceka' check (stanje in ('ceka', 'poslan', 'preuzet', 'prihvacen', 'odbijen', 'neuspjelo')),
  opis text,
  trajna integer not null default 0 check (trajna in (0, 1)),
  pokusaja integer not null default 0,
  poslano text,
  check ((posrednik is null) = (stanje = 'ceka') and (vanjski_id is null) = (stanje = 'ceka') and (xml is null) = (stanje = 'ceka'))
) strict, without rowid;
create index racun_eracun_otvoreni on racun_eracun (stanje) where stanje in ('ceka', 'poslan', 'preuzet');

create trigger racun_eracun_izmjena before update on racun_eracun
  when new.racun_id <> old.racun_id or new.okolina <> old.okolina or new.operater_oib <> old.operater_oib
    or (old.xml is not null and (new.xml is not old.xml or new.posrednik is not old.posrednik or new.vanjski_id is not old.vanjski_id)) begin
  select raise(abort, 'KN003: Poslani eRačun se ne mijenja'); end;
create trigger racun_eracun_brisanje before delete on racun_eracun begin
  select raise(abort, 'KN003: Poslani eRačun se ne mijenja'); end;

create table racun_naplata (
  id integer primary key,
  racun_id text not null references racun_eracun,
  datum text not null,
  iznos integer not null check (iznos <> 0),
  prijavio_id text not null references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) strict;
create index racun_naplata_racun on racun_naplata (racun_id);

create table eracun_primljen (
  posrednik text not null,
  okolina text not null,
  vanjski_id text not null,
  dokument_id text not null references dokument,
  odbijen text,
  odbio_id text references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  primary key (posrednik, okolina, vanjski_id)
) strict, without rowid;
