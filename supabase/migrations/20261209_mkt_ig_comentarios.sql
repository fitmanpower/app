-- Comentarios de los reels anclados: quién comentó y cuándo, para saber si una conversación
-- con palabra clave viene de verdad de un reel anclado (la misma palabra puede estar en otros reels).
-- No se guarda el texto: solo la palabra si el comentario es corto (la palabra clave).
create table if not exists public.mkt_ig_comentarios (
  comment_id text primary key,
  ig_media_id text not null,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  usuario_id text,
  usuario text,
  palabra text,
  at timestamptz not null
);
create index if not exists mkt_ig_comentarios_media on public.mkt_ig_comentarios (ig_media_id, at);
alter table public.mkt_ig_comentarios enable row level security;
create policy mkt_ig_comentarios_sel on public.mkt_ig_comentarios for select to authenticated using (public.mkt_es_miembro(empresa_id));
