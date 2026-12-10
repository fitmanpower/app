-- Comentarios de todas las publicaciones recientes (no solo anclados): marca de lectura completa y palabra CTA del pie.
alter table mkt_ig_media add column if not exists coment_completo boolean not null default false;
alter table mkt_ig_media add column if not exists cta text;
create index if not exists mkt_ig_comentarios_usuario on mkt_ig_comentarios (empresa_id, usuario_id, at);
update mkt_ig_media set coment_completo = true where ig_media_id in (select distinct ig_media_id from mkt_ig_comentarios);
