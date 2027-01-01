create table izvod (
  id text primary key,
  konto text not null references konto,
  iban text not null,
  broj text not null check (trim(broj) <> ''),
  od text not null check (od is date(od)),
  do text not null check (do is date(do) and do >= od),
  godina integer not null generated always as (cast(substr(do, 1, 4) as integer)) stored,
  pocetno integer not null,
  zavrsno integer not null,
  dokument_id text references dokument,
  dodao_id text not null references korisnik,
  kada text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  proknjizio_id text references korisnik,
  proknjizeno text,
  check ((proknjizio_id is null) = (proknjizeno is null)),
  unique (iban, godina, broj)
) strict;

create table izvod_stavka (
  izvod_id text not null references izvod on delete cascade,
  rb integer not null check (rb > 0),
  iznos integer not null check (iznos <> 0),
  podaci text not null check (json_valid(podaci)),
  raspored text check (json_valid(raspored)),
  primary key (izvod_id, rb)
) strict, without rowid;

create table izvod_temeljnica (
  temeljnica_id text primary key references temeljnica,
  izvod_id text not null references izvod
) strict;
create index izvod_temeljnica_izvod on izvod_temeljnica (izvod_id);

create trigger izvod_prije before update on izvod begin
  select raise(abort, 'KN003: Podaci izvoda se ne mijenjaju. Obrišite ga i dodajte ponovno')
    where (old.iban, old.broj, old.od, old.do, old.pocetno, old.zavrsno) is not (new.iban, new.broj, new.od, new.do, new.pocetno, new.zavrsno);
  select raise(abort, 'KN003: Izvod je proknjižen') where old.proknjizeno is not null and new.proknjizeno is not null;
  select raise(abort, 'KN002: Izvod mora proknjižiti osoba s pristupom tvrtki')
    where new.proknjizio_id is not null and not exists (select 1 from korisnik where id = new.proknjizio_id and vrsta = 'osoba');
end;
create trigger izvod_brisanje before delete on izvod begin
  select raise(abort, 'KN003: Izvod je bio proknjižen, pa se ne može obrisati')
    where old.proknjizeno is not null or exists (select 1 from izvod_temeljnica where izvod_id = old.id);
end;
create trigger izvod_stavka_izmjena before update on izvod_stavka begin
  select raise(abort, 'KN003: Stavka izvoda se ne mijenja') where (old.izvod_id, old.rb, old.iznos, old.podaci) is not (new.izvod_id, new.rb, new.iznos, new.podaci);
  select raise(abort, 'KN003: Izvod je proknjižen') where (select proknjizeno from izvod where id = old.izvod_id) is not null;
end;
create trigger izvod_stavka_brisanje before delete on izvod_stavka begin
  select raise(abort, 'KN003: Izvod je proknjižen') where (select proknjizeno from izvod where id = old.izvod_id) is not null;
end;
create trigger izvod_storno before insert on temeljnica when new.storno_od is not null begin
  select raise(abort, 'KN005: Knjiženje izvoda poništava se na samom izvodu')
    where exists (select 1 from izvod_temeljnica t join izvod i on i.id = t.izvod_id where t.temeljnica_id = new.storno_od and i.proknjizeno is not null);
end;

create table nalog (
  id text primary key,
  vrsta text not null check (vrsta in ('uplatnica', 'isplatnica')),
  konto text not null references konto,
  godina integer not null generated always as (cast(substr(datum, 1, 4) as integer)) stored,
  broj integer not null check (broj > 0),
  datum text not null check (datum is date(datum)),
  osoba text not null,
  svrha text not null,
  iznos integer not null check ((vrsta = 'uplatnica') = (iznos > 0) and iznos <> 0),
  temeljnica_id text not null unique references temeljnica,
  unique (konto, vrsta, godina, broj)
) strict;
create trigger nalog_prije before insert on nalog begin
  select raise(abort, 'KN006: Broj naloga mora slijediti prethodni')
    where new.broj is not (select coalesce(max(broj), 0) + 1 from nalog where konto = new.konto and vrsta = new.vrsta and godina = cast(substr(new.datum, 1, 4) as integer));
  select raise(abort, 'KN004: Knjiženje ne odgovara nalogu')
    where (select sum(duguje - potrazuje) from stavka where temeljnica_id = new.temeljnica_id and konto = new.konto) is not new.iznos;
end;
create trigger nalog_bez_izmjene before update on nalog begin select raise(abort, 'KN003: Izdani nalog se ne mijenja'); end;
create trigger nalog_bez_brisanja before delete on nalog begin select raise(abort, 'KN003: Izdani nalog se ne briše'); end;
