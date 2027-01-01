create index temeljnica_datum on temeljnica (datum, broj);

alter table stavka add column datum_racuna text check (datum_racuna is date(datum_racuna));
alter table stavka add column dospijece text check (dospijece is date(dospijece));
