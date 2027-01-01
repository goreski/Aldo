create trigger izvod_stavka_storno after insert on temeljnica when new.storno_od is not null begin
  update izvod_stavka set raspored = null
    where json_extract(raspored, '$.temeljnica.id') = new.storno_od and (select proknjizeno from izvod where id = izvod_id) is null;
end;
