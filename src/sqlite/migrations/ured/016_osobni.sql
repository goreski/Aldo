alter table korisnik add column osobni integer not null default 0 check (osobni in (0, 1));
