alter table partner add column potrosac integer not null default 0 check (potrosac in (0, 1));

create table racun_fiskalni (
  racun_id text primary key references racun,
  podaci text not null check (json_valid(podaci)),
  jir text,
  poslano text,
  pokusaja integer not null default 0,
  greska text,
  trajna integer not null default 0 check (trajna in (0, 1))
) strict, without rowid;
create index racun_fiskalni_ceka on racun_fiskalni (racun_id) where jir is null;

create trigger racun_fiskalni_izmjena before update on racun_fiskalni
  when new.racun_id <> old.racun_id or new.podaci <> old.podaci or old.jir is not null begin
  select raise(abort, 'KN003: Fiskalizirani račun se ne mijenja'); end;
create trigger racun_fiskalni_brisanje before delete on racun_fiskalni begin
  select raise(abort, 'KN003: Fiskalizirani račun se ne mijenja'); end;
