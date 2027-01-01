alter table korisnik add column korisnicko_ime text check (korisnicko_ime = lower(korisnicko_ime));
alter table korisnik add column lozinka text;
alter table korisnik add column administrator integer not null default 0 check (administrator in (0, 1));
create unique index korisnik_ime on korisnik (korisnicko_ime);

alter table pristup add column razina text not null default 'knjizi' check (razina in ('cita', 'knjizi'));

create table sjednica (
  otisak text primary key,
  korisnik_id text not null references korisnik,
  istjece integer not null
) strict, without rowid;
