-- Plantillas de WhatsApp con foto, vídeo o PDF arriba: WhatsApp pide el archivo en cada envío, y la app guarda aquí cuál es el de cada una.
-- El archivo está en el almacén privado mkt-wa (<empresa>/plantillas/…). Solo lo lee y lo cambia la función mkt-wa-oficial.
create table if not exists public.mkt_wa_plantilla_archivos (
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  waba_id text not null,          -- cuenta de WhatsApp que tiene la plantilla
  nombre text not null,
  idioma text not null,
  ruta text not null,
  mime text not null,
  archivo text not null,          -- nombre que ve quien lo recibe (en los PDF)
  at timestamptz not null default now(),
  primary key (empresa_id, waba_id, nombre, idioma)
);
alter table public.mkt_wa_plantilla_archivos enable row level security;
revoke all on public.mkt_wa_plantilla_archivos from public, anon, authenticated;
grant select, insert, update, delete on public.mkt_wa_plantilla_archivos to service_role;
