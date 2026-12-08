-- Portadas de las piezas copiadas desde Instagram (las URL de Instagram caducan).
insert into storage.buckets (id, name, public) values ('mkt-portadas', 'mkt-portadas', true)
on conflict (id) do nothing;
