-- Seguidores nuevos y que dejan de seguir por día.
alter table public.mkt_ig_cuenta_dia add column if not exists seguidores_nuevos integer, add column if not exists dejan_seguir integer;

-- Foto diaria de las visualizaciones de cada publicación: permite calcular las visualizaciones nuevas de un periodo.
create table if not exists public.mkt_ig_media_dia (
  ig_media_id text not null, fecha date not null, empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  visualizaciones integer, alcance integer, primary key (ig_media_id, fecha)
);
alter table public.mkt_ig_media_dia enable row level security;
create policy mkt_ig_media_dia_sel on public.mkt_ig_media_dia for select to authenticated using (public.mkt_es_miembro(empresa_id));

-- Enlaces con contador de clics (enlace de la bio, botón de WhatsApp de la landing…): team.fitmanpower.com/l/<slug>.
create table if not exists public.mkt_enlaces (
  slug text primary key check (slug ~ '^[a-z0-9-]{1,40}$'),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null, destino text not null check (destino ~ '^https://'), creado timestamptz default now()
);
alter table public.mkt_enlaces enable row level security;
create policy mkt_enlaces_sel on public.mkt_enlaces for select to authenticated using (public.mkt_es_miembro(empresa_id));
create policy mkt_enlaces_ins on public.mkt_enlaces for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true));
create policy mkt_enlaces_upd on public.mkt_enlaces for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));

create table if not exists public.mkt_clics (
  id bigint generated always as identity primary key,
  slug text not null references public.mkt_enlaces(slug) on delete cascade,
  empresa_id uuid not null, at timestamptz not null default now()
);
create index if not exists mkt_clics_slug_at on public.mkt_clics (slug, at);
alter table public.mkt_clics enable row level security;
create policy mkt_clics_sel on public.mkt_clics for select to authenticated using (public.mkt_es_miembro(empresa_id));

-- La llama la ruta pública /l/<slug>: apunta el clic (sin datos de la persona) y devuelve el destino.
create or replace function public.mkt_clic(s text, contar boolean default true)
returns text language plpgsql security definer set search_path = public as $$
declare e record;
begin
  select * into e from mkt_enlaces where slug = s;
  if not found then return null; end if;
  if contar then insert into mkt_clics (slug, empresa_id) values (s, e.empresa_id); end if;
  return e.destino;
end $$;
revoke all on function public.mkt_clic(text, boolean) from public;
grant execute on function public.mkt_clic(text, boolean) to anon, authenticated;

alter table public.mkt_ig_media_dia add column if not exists comentarios integer, add column if not exists seguidores integer;
