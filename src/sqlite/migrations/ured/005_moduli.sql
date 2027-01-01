alter table korisnik add column iskljuceni text not null default '[]' check (json_valid(iskljuceni));
alter table tvrtka add column iskljuceni text not null default '[]' check (json_valid(iskljuceni));
