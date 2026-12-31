-- Lead magnets: guarda la versión de antes cada vez que cambia el código (a mano, por Claude o al volver a traerlo), para poder deshacerlo (Carlos, 31-dic).
-- Solo una: deshacer cambia la de ahora por la de antes, así que repetirlo la devuelve.
alter table public.mkt_lm_paginas add column if not exists html_anterior text not null default '';
create or replace function public.mkt_lm_guardar_anterior() returns trigger language plpgsql set search_path = public as $$
begin
  new.html_anterior := old.html;
  return new;
end $$;
drop trigger if exists mkt_lm_anterior on public.mkt_lm_paginas;
create trigger mkt_lm_anterior before update of html on public.mkt_lm_paginas for each row
  when (old.html is distinct from new.html and old.html <> '') execute function public.mkt_lm_guardar_anterior();
