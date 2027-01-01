create table isplate_postavke (
  id integer primary key check (id = 1),
  podaci text not null check (json_type(podaci) = 'object')
) strict;

create table isplata (
  id text primary key,
  verzija integer not null default 1,
  podaci text not null check (json_type(podaci, '$.redovi') = 'array'),
  predlozio_id text not null references korisnik,
  proknjizeno text check (json_type(proknjizeno) = 'array'),
  temeljnica_id text unique references temeljnica,
  check ((proknjizeno is null) = (temeljnica_id is null))
) strict;

create trigger isplata_nova before insert on isplata when new.temeljnica_id is not null begin
  select raise(abort, 'KN004: Isplata se prvo sprema kao nacrt');
end;
create trigger isplata_izmjena before update on isplata when old.temeljnica_id is not null begin
  select raise(abort, 'KN003: Proknjiženo se ne mijenja, koristite storno');
end;
create trigger isplata_bez_brisanja before delete on isplata when old.temeljnica_id is not null begin
  select raise(abort, 'KN003: Proknjiženo se ne briše, koristite storno');
end;
