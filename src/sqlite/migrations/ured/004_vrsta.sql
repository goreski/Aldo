alter table tvrtka add column vrsta text not null default 'tvrtka' check (vrsta in ('tvrtka', 'pojedinac', 'proracunski'));
