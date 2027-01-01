create table potpis (
  dokument_id text primary key references dokument,
  izvornik_id text references dokument,
  korisnik_id text not null references korisnik,
  vlasnik text not null,
  izdao text not null,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) strict, without rowid;
create trigger potpis_bez_izmjene before update on potpis begin select raise(abort, 'KN003: Zapis o potpisu se ne mijenja'); end;
create trigger potpis_bez_brisanja before delete on potpis begin select raise(abort, 'KN003: Zapis o potpisu se ne briše'); end;
