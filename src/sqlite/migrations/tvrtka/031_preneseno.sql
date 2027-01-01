create table preneseno (
  id integer primary key,
  vrsta text not null check (vrsta in ('pdv', 'ira', 'ura', 'joppd', 'tvrtka', 'prijenos')),
  godina integer,
  program text not null,
  podaci text not null check (json_valid(podaci)),
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) strict;
create index preneseno_godina on preneseno (vrsta, godina);
create trigger preneseno_bez_izmjene before update on preneseno begin
  select raise(abort, 'KN003: Preneseni podaci se ne mijenjaju'); end;
create trigger preneseno_bez_brisanja before delete on preneseno begin
  select raise(abort, 'KN003: Preneseni podaci se ne brišu'); end;
