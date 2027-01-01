create table trag_predmet (
  trag_id integer not null references trag,
  predmet text not null,
  primary key (trag_id, predmet)
) strict, without rowid;
create index trag_predmet_predmet on trag_predmet (predmet, trag_id);
create trigger trag_predmet_bez_izmjene before update on trag_predmet begin select raise(abort, 'KN003: Trag se ne mijenja'); end;
create trigger trag_predmet_bez_brisanja before delete on trag_predmet begin select raise(abort, 'KN003: Trag se ne briše'); end;
create index trag_tvrtka on trag (tvrtka_id, id);
