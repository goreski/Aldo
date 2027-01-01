create table skupina_konta (
  broj text primary key check (length(broj) between 1 and 7 and broj not glob '*[^0-9]*'),
  naziv text not null
) strict;
