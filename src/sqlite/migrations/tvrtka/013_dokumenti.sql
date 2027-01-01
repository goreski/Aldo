alter table dokument add column vrsta text not null default 'ostalo' check (vrsta in ('izvod', 'eracun', 'tablica', 'pdf', 'slika', 'ostalo'));
alter table dokument add column stanje text not null default 'ceka' check (stanje in ('ceka', 'pitanje', 'spremljen'));
alter table dokument add column biljeska text;
alter table dokument add column trazi_konto integer not null default 0 check (trazi_konto in (0, 1));
alter table dokument add column odgovor text;

update dokument set stanje = 'spremljen';
create index prijedlog_dokument on prijedlog (dokument_id) where dokument_id is not null;
create index izvod_dokument on izvod (dokument_id) where dokument_id is not null;
