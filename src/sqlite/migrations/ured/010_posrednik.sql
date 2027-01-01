create table posrednik (
  tvrtka_id text primary key references tvrtka on delete cascade,
  vrsta text not null,
  okolina text not null check (okolina in ('test', 'produkcija')),
  pristup text not null check (json_valid(pristup))
) strict, without rowid;
