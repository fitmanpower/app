-- Datos del perfil de Instagram para la vista Perfil, y portada guardada por publicación.
alter table public.mkt_ig_cuentas add column if not exists nombre text, add column if not exists bio text,
  add column if not exists web text, add column if not exists siguiendo integer, add column if not exists foto_url text;
alter table public.mkt_ig_media add column if not exists portada text;
