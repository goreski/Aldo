alter table korisnik add column obrisan text;
alter table korisnik add column obrisao_id text references korisnik;
