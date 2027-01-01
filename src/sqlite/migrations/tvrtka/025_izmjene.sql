create table izmjena (
  id text primary key,
  radnja text not null check (radnja <> ''),
  ulaz text not null check (json_type(ulaz) = 'object'),
  razlog text,
  predlozio_id text not null references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  stanje text not null default 'ceka' check (stanje in ('ceka', 'odobreno', 'odbijeno')),
  komentar text,
  odlucio_id text references korisnik,
  odluceno text,
  check ((stanje = 'ceka') = (odluceno is null)),
  check ((odlucio_id is null) = (odluceno is null))
) strict;
create index izmjena_ceka on izmjena (stanje, kada);
