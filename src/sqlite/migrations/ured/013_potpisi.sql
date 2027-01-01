create table potpisni_certifikat (
  id text primary key,
  korisnik_id text not null references korisnik on delete cascade,
  nacin text not null,
  pristup text not null check (json_valid(pristup)),
  lanac text not null check (json_valid(lanac)),
  otisak text not null,
  unique (korisnik_id, nacin, otisak)
) strict, without rowid;
