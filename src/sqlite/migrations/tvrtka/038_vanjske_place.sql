create table vanjska_placa_postavke (
  izvor text primary key,
  podaci text not null check (json_type(podaci) = 'object')
) strict;

create table vanjska_placa (
  id text primary key,
  izvor text not null,
  mjesec text not null check (mjesec glob '[0-9][0-9][0-9][0-9]-[0-1][0-9]'),
  vrsta text not null check (vrsta in ('osnovni', 'dodatni', 'korektivni')),
  obracun text not null check (json_type(obracun) = 'object'),
  temeljnica_id text not null unique references temeljnica
) strict;

create trigger vanjska_placa_jednom before insert on vanjska_placa when new.vrsta = 'osnovni' begin
  select raise(abort, 'KN008: Osnovni obračun za taj mjesec već je proknjižen')
    where exists (select 1 from vanjska_placa p where p.izvor = new.izvor and p.mjesec = new.mjesec and p.vrsta = 'osnovni'
      and not exists (select 1 from temeljnica where storno_od = p.temeljnica_id));
end;
create trigger vanjska_placa_izmjena before update on vanjska_placa begin
  select raise(abort, 'KN003: Proknjiženo se ne mijenja, koristite storno'); end;
create trigger vanjska_placa_bez_brisanja before delete on vanjska_placa begin
  select raise(abort, 'KN003: Proknjiženo se ne briše, koristite storno'); end;
