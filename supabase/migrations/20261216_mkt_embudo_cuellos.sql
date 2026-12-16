-- «Cuellos de botella» del embudo (pestaña 🚦 en cada embudo): plan de acción y objetivos por paso.
-- Pasos: cpm, optin (registros ÷ visitas), grupo (entradas WA ÷ registros), c1_grupo (Clase 1 ÷ grupo),
-- c1_c2, c2_c3, agenda (agendas ÷ Clase 3), cierre (ventas ÷ agendas). En la app: c1 = inaugural, c2 = Clase 1…

create table if not exists public.mkt_embudo_acciones (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  embudo_id uuid not null references public.mkt_embudos(id) on delete cascade,
  edicion_id uuid references public.mkt_embudo_ediciones(id) on delete set null, -- edición en la que se detectó
  accion text not null default '',
  paso text check (paso in ('cpm','optin','grupo','c1_grupo','c1_c2','c2_c3','agenda','cierre')),
  responsable text,
  fecha date,
  estado text not null default 'pendiente' check (estado in ('pendiente','en_curso','hecha','descartada')),
  resultado text,
  notas text,
  orden integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mkt_embudo_acciones_embudo on public.mkt_embudo_acciones (embudo_id, orden);

-- Objetivo de cada paso (fracción: 0,27 = 27 %; en cpm, euros). Sin fila = se usa la media de las ediciones anteriores.
create table if not exists public.mkt_embudo_objetivos (
  embudo_id uuid not null references public.mkt_embudos(id) on delete cascade,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  paso text not null check (paso in ('cpm','optin','grupo','c1_grupo','c1_c2','c2_c3','agenda','cierre')),
  objetivo numeric not null,
  updated_at timestamptz not null default now(),
  primary key (embudo_id, paso)
);

-- Mismas políticas que mkt_embudo_ediciones: leer = miembro de la empresa; crear/editar/borrar = editor.
alter table public.mkt_embudo_acciones enable row level security;
alter table public.mkt_embudo_objetivos enable row level security;

drop policy if exists "leer acciones" on public.mkt_embudo_acciones;
create policy "leer acciones" on public.mkt_embudo_acciones for select to authenticated using (public.mkt_es_miembro(empresa_id));
drop policy if exists "crear acciones" on public.mkt_embudo_acciones;
create policy "crear acciones" on public.mkt_embudo_acciones for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true));
drop policy if exists "editar acciones" on public.mkt_embudo_acciones;
create policy "editar acciones" on public.mkt_embudo_acciones for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));
drop policy if exists "borrar acciones" on public.mkt_embudo_acciones;
create policy "borrar acciones" on public.mkt_embudo_acciones for delete to authenticated using (public.mkt_es_miembro(empresa_id, true));

drop policy if exists "leer objetivos" on public.mkt_embudo_objetivos;
create policy "leer objetivos" on public.mkt_embudo_objetivos for select to authenticated using (public.mkt_es_miembro(empresa_id));
drop policy if exists "crear objetivos" on public.mkt_embudo_objetivos;
create policy "crear objetivos" on public.mkt_embudo_objetivos for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true));
drop policy if exists "editar objetivos" on public.mkt_embudo_objetivos;
create policy "editar objetivos" on public.mkt_embudo_objetivos for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));
drop policy if exists "borrar objetivos" on public.mkt_embudo_objetivos;
create policy "borrar objetivos" on public.mkt_embudo_objetivos for delete to authenticated using (public.mkt_es_miembro(empresa_id, true));

-- CPM: los embudos con el paso de Meta Ads ganan «Impresiones» (automática, oculta) y «CPM» (fórmula), detrás del CTR.
-- mkt-embudo-sync ya pide las impresiones a Meta; con la métrica puesta las guarda en valores_auto.impresiones.
-- Los embudos nuevos las traen del constructor (logica.ts → generar).
update public.mkt_embudos e
set metricas = (
  with pos as (
    select coalesce((select c.o from jsonb_array_elements(e.metricas) with ordinality as c(y, o) where c.y->>'k' = 'ctr' limit 1), 0) as p
  )
  select jsonb_agg(t.x order by t.o, t.sub)
  from (
    select m.x, m.o, 0 as sub from jsonb_array_elements(e.metricas) with ordinality as m(x, o)
    union all
    select n.x, (select p from pos), n.sub
    from (values
      (jsonb_build_object('k','impresiones','n','Impresiones','g','Captación','origen','auto','fuente','meta.impresiones','fmt','num','oculta',true,
                          'ayuda','Impresiones de las campañas del embudo en Meta Ads (sirven para el CPM).'), 1),
      (jsonb_build_object('k','cpm','n','CPM (coste por 1.000 impresiones)','g','Captación','origen','formula','f','inversion / impresiones * 1000',
                          'fmt','eur','mejor','bajo','ayuda','Inversión ÷ impresiones × 1.000.'), 2)
    ) as n(x, sub)
  ) t
)
where coalesce((e.cfg->'bloques'->>'meta')::boolean, false)
  and not exists (select 1 from jsonb_array_elements(e.metricas) m where m->>'k' in ('impresiones', 'cpm'));
