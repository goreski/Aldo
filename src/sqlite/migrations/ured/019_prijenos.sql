alter table tvrtka add column u_prijenosu integer not null default 0 check (u_prijenosu in (0, 1));
