-- Lead Magnets: agente de IA (chat) y páginas a medida (HTML propio, hecho por el agente o traído de un artefacto) con las mismas métricas.
-- No borra nada. Añade el tipo «medida», las visitas y los clics, y la conversación con el agente (que guarda cada versión).

-- ── 1. Tipo «medida» ──────────────────────────────────────────────────────────────────────────────────────────────
alter table public.mkt_lead_magnets add column if not exists html text not null default '';
alter table public.mkt_lead_magnets drop constraint if exists mkt_lm_tipo, drop constraint if exists mkt_lm_publicable;
alter table public.mkt_lead_magnets
  add constraint mkt_lm_tipo check (tipo in ('hibrido_2_pasos', 'quiz_diagnostico', 'guia_interactiva', 'calculadora', 'pdf_directo', 'medida')),
  add constraint mkt_lm_html check (length(html) <= 600000),
  add constraint mkt_lm_publicable check (not publicado or (slug is not null and tipo is not null and (tipo <> 'medida' or html <> '')));

-- ── 2. Conversación con el agente: una fila por mensaje, con la versión que salió de él ───────────────────────────
-- La escribe la función mkt-ia-lead-magnet. El equipo solo añade filas al traer una página ya hecha.
create table if not exists public.mkt_lm_charla (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  lead_magnet_id text not null,
  autor uuid,
  peticion text not null default '',
  respuesta text not null default '',
  estado text not null default 'haciendo' check (estado in ('haciendo', 'lista', 'error')),
  html text check (length(html) <= 600000),
  cambios jsonb,
  avisos text[] not null default '{}',
  created_at timestamptz not null default now(),
  foreign key (empresa_id, lead_magnet_id) references public.mkt_lead_magnets (empresa_id, id) on delete cascade on update cascade
);
create index if not exists mkt_lm_charla_lm on public.mkt_lm_charla (empresa_id, lead_magnet_id, created_at desc);
alter table public.mkt_lm_charla enable row level security;
create policy leer on public.mkt_lm_charla for select to authenticated using (empresa_id in (select public.mkt_mis_empresas()));
create policy crear on public.mkt_lm_charla for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true) and estado = 'lista' and autor = auth.uid());
revoke all on public.mkt_lm_charla from anon;
revoke update, delete, truncate on public.mkt_lm_charla from authenticated;

-- ── 3. Visitas y clics ────────────────────────────────────────────────────────────────────────────────────────────
-- Desde ahora hay una fila por visita aunque no conteste (respuestas vacías). clics = {"texto del botón": veces}.
alter table public.mkt_lead_magnet_respuestas add column if not exists clics jsonb not null default '{}'::jsonb;

-- La página llama al abrirse (p_clics vacío) y luego con el total de clics desde que se abrió. Si se recarga, los botones de antes se conservan.
create or replace function public.mkt_lm_medir(p_id uuid, s text, p_clics jsonb default '{}'::jsonb, p_utm jsonb default '{}'::jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare l record;
begin
  select empresa_id, id, slug into l from mkt_lead_magnets where slug = s and publicado;
  if not found or p_id is null then return false; end if;
  insert into mkt_lead_magnet_respuestas as r (id, empresa_id, lead_magnet_id, slug, clics, utm)
  values (p_id, l.empresa_id, l.id, l.slug, mkt_lm_limpio(p_clics, 40, 3, '^.{1,60}$'), mkt_lm_limpio(p_utm, 12, 200, '^(utm_[a-z_]{1,20}|fbclid|gclid|ref|pieza)$'))
  on conflict (id) do update set clics = mkt_lm_limpio(r.clics || excluded.clics, 40, 3, '.'),
    utm = case when r.utm = '{}'::jsonb then excluded.utm else r.utm end
  where r.empresa_id = excluded.empresa_id and r.lead_magnet_id = excluded.lead_magnet_id;
  return found;
end $$;
revoke all on function public.mkt_lm_medir(uuid, text, jsonb, jsonb) from public;
grant execute on function public.mkt_lm_medir(uuid, text, jsonb, jsonb) to anon, authenticated;

-- ── 4. Página pública: la misma de antes y, si es a medida, su HTML ───────────────────────────────────────────────
create or replace function public.mkt_lm_publico(s text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('slug', l.slug, 'cta', l.cta, 'nombre', l.nombre, 'tipo', l.tipo, 'promesa', l.promesa, 'config', l.config,
    'html', case when l.tipo = 'medida' then l.html else '' end,
    'casos', coalesce((select jsonb_agg(c.dato order by c.n) from (
      select row_number() over (order by array_position(l.caso_ids, r.id) nulls last, r.created_at desc) as n,
        jsonb_build_object('id', r.id, 'nombre', r.contenido->'nombre', 'edad', r.contenido->'edad', 'kilos_perdidos', r.contenido->'kilos_perdidos',
          'cita', r.contenido->'cita', 'tema', r.contenido->'tema', 'foto_url', r.contenido->'foto_url') as dato
      from mkt_recursos_lm r
      where r.empresa_id = l.empresa_id and r.categoria = 'caso_exito' and r.activo and r.contenido->'autorizado' = 'true'::jsonb
        and (r.id = any (l.caso_ids) or l.config#>'{casos,auto}' = 'true'::jsonb)
      ) c where c.n <= case when l.config#>>'{casos,max}' ~ '^[0-6]$' then (l.config#>>'{casos,max}')::int else 2 end), '[]'::jsonb),
    'recursos', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'categoria', r.categoria, 'titulo', r.titulo, 'texto', coalesce(r.contenido->>'texto', '')) order by x.n)
      from jsonb_array_elements_text(case when jsonb_typeof(l.config->'recurso_ids') = 'array' then l.config->'recurso_ids' else '[]'::jsonb end) with ordinality x(rid, n)
      join mkt_recursos_lm r on r.id::text = x.rid and r.empresa_id = l.empresa_id and r.activo and r.categoria <> 'caso_exito'), '[]'::jsonb))
  from mkt_lead_magnets l where l.slug = s and l.publicado;
$$;

-- ── 5. Métricas: ahora separa visitas de respuestas ───────────────────────────────────────────────────────────────
drop function if exists public.mkt_lm_metricas(uuid);
create function public.mkt_lm_metricas(eid uuid)
returns table (lead_magnet_id text, visitas bigint, semana bigint, respuestas bigint, pdf bigint, cta bigint, ultima timestamptz, top jsonb, clics jsonb)
language sql stable security invoker set search_path = public as $$
  with r as (select * from mkt_lead_magnet_respuestas where empresa_id = eid),
  t as (select r.lead_magnet_id, e.k, e.v, count(*) n from r cross join lateral jsonb_each_text(r.respuestas) e(k, v) group by 1, 2, 3),
  k as (select r.lead_magnet_id, e.k, count(*) n from r cross join lateral jsonb_each_text(r.clics) e(k, v) group by 1, 2)
  select r.lead_magnet_id, count(*), count(*) filter (where r.created_at > now() - interval '7 days'),
    count(*) filter (where r.respuestas <> '{}'::jsonb or r.resultado_clave is not null),
    count(*) filter (where r.descargo_pdf), count(*) filter (where r.clico_cta), max(r.created_at),
    coalesce((select jsonb_agg(jsonb_build_object('p', t.k, 'v', t.v, 'n', t.n) order by t.n desc, t.v)
      from (select * from t where t.lead_magnet_id = r.lead_magnet_id order by t.n desc limit 60) t), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('v', k.k, 'n', k.n) order by k.n desc, k.k)
      from (select * from k where k.lead_magnet_id = r.lead_magnet_id order by k.n desc limit 12) k), '[]'::jsonb)
  from r group by r.lead_magnet_id;
$$;
revoke all on function public.mkt_lm_metricas(uuid) from public, anon;
grant execute on function public.mkt_lm_metricas(uuid) to authenticated, service_role;
