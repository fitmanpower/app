-- Enlaces de reserva › Momento del embudo: dónde se mandó el enlace (en clase, setter, email, grupo de WhatsApp…).
-- Se guarda en la llamada y, como último momento, en la ficha del lead.
alter table public.mkt_citas add column if not exists momento text;
alter table public.mkt_personas add column if not exists momento_embudo text;
