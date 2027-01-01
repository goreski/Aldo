alter table prijedlog add column izmjena text check (json_valid(izmjena));
