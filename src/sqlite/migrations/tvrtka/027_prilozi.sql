create table prilog (
  id integer primary key,
  temeljnica_id text not null references temeljnica,
  dokument_id text not null references dokument,
  dodao_id text not null references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  maknuo_id text references korisnik,
  maknuto text,
  check ((maknuo_id is null) = (maknuto is null))
) strict;
create unique index prilog_temeljnica on prilog (temeljnica_id, dokument_id) where maknuto is null;
create index prilog_dokument on prilog (dokument_id) where maknuto is null;
create index temeljnica_dokument on temeljnica (dokument_id) where dokument_id is not null;

create trigger prilog_prije before insert on prilog begin
  select raise(abort, 'KN003: Zapis o prilogu već postoji') where exists (select 1 from prilog where id = new.id);
  select raise(abort, 'KN002: Prilog dodaje osoba s pristupom tvrtki')
    where not exists (select 1 from korisnik where id = new.dodao_id and vrsta = 'osoba');
  select raise(abort, 'KN008: Dokument je već uz tu temeljnicu')
    where exists (select 1 from temeljnica where id = new.temeljnica_id and dokument_id = new.dokument_id)
       or exists (select 1 from prilog where temeljnica_id = new.temeljnica_id and dokument_id = new.dokument_id and maknuto is null);
end;
create trigger prilog_mijenjaj before update on prilog begin
  select raise(abort, 'KN003: Zapis o prilogu se ne mijenja')
    where old.maknuto is not null or new.maknuto is null or new.id <> old.id or new.temeljnica_id <> old.temeljnica_id
       or new.dokument_id <> old.dokument_id or new.dodao_id <> old.dodao_id or new.kada <> old.kada;
  select raise(abort, 'KN002: Prilog miče osoba s pristupom tvrtki')
    where not exists (select 1 from korisnik where id = new.maknuo_id and vrsta = 'osoba');
end;
create trigger prilog_bez_brisanja before delete on prilog begin
  select raise(abort, 'KN003: Zapis o prilogu se ne briše'); end;
