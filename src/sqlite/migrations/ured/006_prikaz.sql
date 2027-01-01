alter table korisnik add column prikaz text not null default '{}' check (json_valid(prikaz));
