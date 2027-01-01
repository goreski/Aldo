alter table prijava add column obnova integer not null default 0 check (obnova in (0, 1));
