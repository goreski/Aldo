alter table korisnik add column slika blob check (length(slika) <= 200000);
