create table prijasnje_ime (
  korisnik_id text not null references korisnik,
  ime text not null,
  do_kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) strict;

drop trigger korisnik_bez_izmjene;
create trigger korisnik_bez_izmjene before update on korisnik when new.id <> old.id or new.vrsta <> old.vrsta begin
  select raise(abort, 'KN003: Od zapisa o korisniku mijenja se samo ime'); end;
create trigger korisnik_ime after update on korisnik when new.ime <> old.ime begin
  insert into prijasnje_ime (korisnik_id, ime) values (old.id, old.ime); end;

create trigger prijasnje_ime_bez_izmjene before update on prijasnje_ime begin
  select raise(abort, 'KN003: Prijašnje ime se ne mijenja'); end;
create trigger prijasnje_ime_bez_brisanja before delete on prijasnje_ime begin
  select raise(abort, 'KN003: Prijašnje ime se ne briše'); end;
