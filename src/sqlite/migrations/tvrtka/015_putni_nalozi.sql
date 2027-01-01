create table putni_postavke (
  id integer primary key check (id = 1),
  podaci text not null check (json_valid(podaci))
) strict;

create table putni_nalog (
  id text primary key,
  radnik_id text not null references radnik,
  verzija integer not null default 1,
  nalog text not null check (json_valid(nalog)),
  predlozio_id text not null references korisnik,
  godina integer,
  broj integer check (broj > 0),
  izdao_id text references korisnik,
  obracun text check (json_valid(obracun)),
  obracunao_id text references korisnik,
  proknjizeno text check (json_valid(proknjizeno)),
  temeljnica_id text unique references temeljnica,
  ponisten text check (trim(ponisten) <> ''),
  unique (godina, broj),
  check ((broj is null) = (izdao_id is null) and (broj is null) = (godina is null)),
  check ((obracun is null) = (obracunao_id is null)),
  check ((proknjizeno is null) = (temeljnica_id is null))
) strict;

create trigger putni_novi before insert on putni_nalog when new.broj is not null or new.temeljnica_id is not null begin
  select raise(abort, 'KN004: Putni nalog se prvo sprema kao nacrt');
end;
create trigger putni_izmjena before update on putni_nalog begin
  select raise(abort, 'KN003: Proknjiženo se ne mijenja, koristite storno')
    where old.temeljnica_id is not null and not exists (select 1 from temeljnica where storno_od = old.temeljnica_id);
  select raise(abort, 'KN003: Poništen putni nalog se ne mijenja') where old.ponisten is not null;
  select raise(abort, 'KN003: Izdan putni nalog se ne mijenja. Poništite ga i napravite novi')
    where old.broj is not null and (new.broj is not old.broj or new.godina is not old.godina or new.izdao_id is not old.izdao_id or new.nalog <> old.nalog or new.radnik_id <> old.radnik_id);
  select raise(abort, 'KN002: Putni nalog mora izdati osoba s pristupom tvrtki')
    where new.izdao_id is not old.izdao_id and not exists (select 1 from korisnik where id = new.izdao_id and vrsta = 'osoba');
  select raise(abort, 'KN004: Prvo izdajte putni nalog') where new.broj is null and (new.temeljnica_id is not null or new.ponisten is not null);
end;
create trigger putni_bez_brisanja before delete on putni_nalog when old.broj is not null begin
  select raise(abort, 'KN003: Izdan putni nalog se ne briše, nego poništava');
end;
