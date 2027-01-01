alter table tvrtka add column testna integer not null default 0 check (testna in (0, 1));
create unique index tvrtka_testna on tvrtka (testna) where testna = 1;
create trigger tvrtka_testna_stalna before update of testna on tvrtka when new.testna <> old.testna begin select raise(abort, 'KN003: Oznaka testne tvrtke se ne mijenja'); end;

create table testna_tvrtka (
  jedan integer primary key check (jedan = 1),
  dodana text not null
) strict;
