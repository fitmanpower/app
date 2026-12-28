-- Lead Magnets: módulo propio (/marketing/lead-magnets) con página pública en /lm/<slug>. Aparte de mkt_formularios (cualificación de llamadas).
-- No borra ni cambia nada guardado: añade columnas a mkt_lead_magnets (las filas de antes siguen igual, sin página), crea dos tablas y
-- rellena la fila DULCE. No toca mkt_enlaces: /l/dulce sigue llevando a donde lleva hoy.

-- ── 1. mkt_lead_magnets ───────────────────────────────────────────────────────────────────────────────────────────
-- tipo vacío = solo la palabra clave del calendario, como hasta ahora (sin página propia).
alter table public.mkt_lead_magnets
  add column if not exists slug text,
  add column if not exists enlace_slug text,
  add column if not exists tipo text,
  add column if not exists promesa text not null default '',
  add column if not exists config jsonb not null default '{}'::jsonb,
  add column if not exists pieza_ids text[] not null default '{}',
  add column if not exists caso_ids uuid[] not null default '{}',
  add column if not exists origen text not null default 'manual',
  add column if not exists auto_cfg jsonb not null default '{}'::jsonb,
  add column if not exists entrega_cfg jsonb not null default '{"proveedor":"zerochats"}'::jsonb,
  add column if not exists publicado boolean not null default false,
  add column if not exists created_at timestamptz not null default now();

alter table public.mkt_lead_magnets
  add constraint mkt_lm_slug check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 2 and 40),
  add constraint mkt_lm_enlace check (enlace_slug ~ '^[a-z0-9-]{1,40}$'),
  add constraint mkt_lm_tipo check (tipo in ('hibrido_2_pasos', 'quiz_diagnostico', 'guia_interactiva', 'calculadora', 'pdf_directo')),
  add constraint mkt_lm_origen check (origen in ('manual', 'auto_contenido')),
  add constraint mkt_lm_config check (jsonb_typeof(config) = 'object'),
  add constraint mkt_lm_proveedor check (coalesce(entrega_cfg->>'proveedor', '') in ('zerochats', 'ia_interna')),
  add constraint mkt_lm_publicable check (not publicado or (slug is not null and tipo is not null));

-- La dirección /lm/<slug> no lleva la empresa, así que no se puede repetir en ninguna (igual que mkt_enlaces y mkt_lan_paginas).
create unique index if not exists mkt_lead_magnets_slug on public.mkt_lead_magnets (slug);

-- ── 2. Biblioteca reutilizable: casos de éxito, bloques de valor, objeciones y CTA ────────────────────────────────
-- contenido de un caso de éxito: {nombre, edad, kilos_perdidos, cita, tema, foto_url, autorizado}. De los demás: {texto}.
create table if not exists public.mkt_recursos_lm (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  categoria text not null check (categoria in ('caso_exito', 'bloque_valor', 'objecion', 'cta')),
  titulo text not null,
  contenido jsonb not null default '{}'::jsonb check (jsonb_typeof(contenido) = 'object'),
  tags text[] not null default '{}',
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  check (categoria <> 'caso_exito' or jsonb_typeof(contenido->'autorizado') is not distinct from 'boolean')
);
create index if not exists mkt_recursos_lm_empresa on public.mkt_recursos_lm (empresa_id, categoria, created_at desc);
alter table public.mkt_recursos_lm enable row level security;
create policy leer on public.mkt_recursos_lm for select to authenticated using (empresa_id in (select public.mkt_mis_empresas()));
create policy crear on public.mkt_recursos_lm for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true));
create policy editar on public.mkt_recursos_lm for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));
create policy borrar on public.mkt_recursos_lm for delete to authenticated using (public.mkt_es_miembro(empresa_id, true));

-- Un caso solo se puede añadir a un lead magnet si la persona lo ha autorizado (y es de la misma empresa).
-- Si después se retira el permiso, la página deja de enseñarlo sola (mkt_lm_publico lo vuelve a comprobar).
create or replace function public.mkt_lm_casos_ok() returns trigger language plpgsql set search_path = public as $$
begin
  if exists (
    select 1 from unnest(new.caso_ids) c
    where (tg_op = 'INSERT' or not c = any (old.caso_ids))
      and not exists (select 1 from mkt_recursos_lm r where r.id = c and r.empresa_id = new.empresa_id and r.categoria = 'caso_exito' and r.contenido->'autorizado' = 'true'::jsonb)
  ) then raise exception 'Solo se pueden añadir casos de éxito autorizados'; end if;
  return new;
end $$;
drop trigger if exists mkt_lm_casos_ok on public.mkt_lead_magnets;
create trigger mkt_lm_casos_ok before insert or update of caso_ids on public.mkt_lead_magnets for each row execute function public.mkt_lm_casos_ok();

-- ── 3. Respuestas de la gente ─────────────────────────────────────────────────────────────────────────────────────
-- id = número al azar de cada visita, lo crea el navegador. No se guarda nada que identifique a la persona.
-- lead_magnet_id es text porque la clave de mkt_lead_magnets es (empresa_id, id) con id de texto («DULCE»).
create table if not exists public.mkt_lead_magnet_respuestas (
  id uuid primary key,
  empresa_id uuid not null,
  lead_magnet_id text not null,
  slug text not null,
  respuestas jsonb not null default '{}'::jsonb,
  resultado_clave text,
  descargo_pdf boolean not null default false,
  clico_cta boolean not null default false,
  utm jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  foreign key (empresa_id, lead_magnet_id) references public.mkt_lead_magnets (empresa_id, id) on delete cascade on update cascade
);
create index if not exists mkt_lm_respuestas_lm on public.mkt_lead_magnet_respuestas (empresa_id, lead_magnet_id, created_at desc);
alter table public.mkt_lead_magnet_respuestas enable row level security;
-- El equipo solo lee. Quien contesta no entra en la tabla: escribe con las dos funciones de abajo, solo en la fila de su visita.
create policy leer on public.mkt_lead_magnet_respuestas for select to authenticated using (empresa_id in (select public.mkt_mis_empresas()));
revoke insert, update, delete, truncate on public.mkt_lead_magnet_respuestas from anon, authenticated;
revoke select on public.mkt_lead_magnet_respuestas from anon;

-- Se queda con textos cortos y como mucho n claves (y, si se pide, solo las que cumplen el patrón).
create or replace function public.mkt_lm_limpio(j jsonb, n int, largo int, patron text) returns jsonb language sql immutable set search_path = public as $$
  select coalesce(jsonb_object_agg(k, left(v, largo)), '{}'::jsonb)
  from (select k, v from jsonb_each_text(case when jsonb_typeof(j) = 'object' then j else '{}'::jsonb end) e(k, v)
        where k ~ patron and v is not null order by k limit n) t;
$$;

create or replace function public.mkt_lm_responder(p_id uuid, s text, p_respuestas jsonb, p_clave text default null, p_utm jsonb default '{}'::jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare l record;
begin
  select empresa_id, id, slug into l from mkt_lead_magnets where slug = s and publicado;
  if not found or p_id is null then return false; end if;
  insert into mkt_lead_magnet_respuestas as r (id, empresa_id, lead_magnet_id, slug, respuestas, resultado_clave, utm)
  values (p_id, l.empresa_id, l.id, l.slug, mkt_lm_limpio(p_respuestas, 40, 120, '^[a-z0-9_]{1,46}$'), left(nullif(p_clave, ''), 200),
    mkt_lm_limpio(p_utm, 12, 200, '^(utm_[a-z_]{1,20}|fbclid|gclid|ref|pieza)$'))
  on conflict (id) do update set respuestas = excluded.respuestas, resultado_clave = excluded.resultado_clave,
    utm = case when r.utm = '{}'::jsonb then excluded.utm else r.utm end
  where r.empresa_id = excluded.empresa_id and r.lead_magnet_id = excluded.lead_magnet_id;
  return found;
end $$;

-- que: 'pdf' (ha descargado) o 'cta' (ha pulsado WhatsApp). Crea la fila si aún no está (pdf_directo no tiene preguntas).
create or replace function public.mkt_lm_marcar(p_id uuid, s text, que text, p_utm jsonb default '{}'::jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare l record;
begin
  if que is null or que not in ('pdf', 'cta') then return false; end if;
  select empresa_id, id, slug into l from mkt_lead_magnets where slug = s and publicado;
  if not found or p_id is null then return false; end if;
  insert into mkt_lead_magnet_respuestas as r (id, empresa_id, lead_magnet_id, slug, descargo_pdf, clico_cta, utm)
  values (p_id, l.empresa_id, l.id, l.slug, que = 'pdf', que = 'cta', mkt_lm_limpio(p_utm, 12, 200, '^(utm_[a-z_]{1,20}|fbclid|gclid|ref|pieza)$'))
  on conflict (id) do update set descargo_pdf = r.descargo_pdf or excluded.descargo_pdf, clico_cta = r.clico_cta or excluded.clico_cta
  where r.empresa_id = excluded.empresa_id and r.lead_magnet_id = excluded.lead_magnet_id;
  return found;
end $$;

-- ── 4. Lo que lee la página pública ───────────────────────────────────────────────────────────────────────────────
-- Solo lo publicado, sin entrega_cfg ni auto_cfg. Los casos: los asignados y, si config.casos.auto, se completa con los últimos autorizados.
create or replace function public.mkt_lm_publico(s text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('slug', l.slug, 'cta', l.cta, 'nombre', l.nombre, 'tipo', l.tipo, 'promesa', l.promesa, 'config', l.config,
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

revoke all on function public.mkt_lm_limpio(jsonb, int, int, text) from public, anon, authenticated;
revoke all on function public.mkt_lm_responder(uuid, text, jsonb, text, jsonb) from public;
revoke all on function public.mkt_lm_marcar(uuid, text, text, jsonb) from public;
revoke all on function public.mkt_lm_publico(text) from public;
grant execute on function public.mkt_lm_responder(uuid, text, jsonb, text, jsonb), public.mkt_lm_marcar(uuid, text, text, jsonb), public.mkt_lm_publico(text) to anon, authenticated;

-- ── 5. Para el panel y para el envío (con los permisos de quien llama: el RLS limita a su empresa) ────────────────
create or replace function public.mkt_lm_metricas(eid uuid)
returns table (lead_magnet_id text, respuestas bigint, semana bigint, pdf bigint, cta bigint, ultima timestamptz, top jsonb)
language sql stable security invoker set search_path = public as $$
  with r as (select * from mkt_lead_magnet_respuestas where empresa_id = eid),
  t as (select r.lead_magnet_id, e.k, e.v, count(*) n from r cross join lateral jsonb_each_text(r.respuestas) e(k, v) group by 1, 2, 3)
  select r.lead_magnet_id, count(*), count(*) filter (where r.created_at > now() - interval '7 days'), count(*) filter (where r.descargo_pdf),
    count(*) filter (where r.clico_cta), max(r.created_at),
    coalesce((select jsonb_agg(jsonb_build_object('p', t.k, 'v', t.v, 'n', t.n) order by t.n desc, t.v)
      from (select * from t where t.lead_magnet_id = r.lead_magnet_id order by t.n desc limit 60) t), '[]'::jsonb)
  from r group by r.lead_magnet_id;
$$;

-- Qué enviar a quien escribe una palabra clave. La usan el panel, la función mkt-ia-lead-magnet (accion «entrega») y, más adelante,
-- un trigger de mkt_piezas o la IA que sustituya a ZeroChats. Devuelve null si no hay ninguno publicado.
create or replace function public.mkt_lm_por_palabra(eid uuid, palabra text) returns jsonb
language sql stable security invoker set search_path = public as $$
  with norma as (select btrim(regexp_replace(translate(upper(coalesce(palabra, '')), 'ÁÉÍÓÚÜ', 'AEIOUU'), '[^A-Z0-9Ñ]+', ' ', 'g')) as p),
  l as (
    select m.*, e.slug is not null as hay_corto, e.destino,
      'https://team.fitmanpower.com/lm/' || m.slug as pagina,
      case when e.slug is not null then 'https://team.fitmanpower.com/l/' || e.slug else 'https://team.fitmanpower.com/lm/' || m.slug end as enlace
    from mkt_lead_magnets m cross join norma left join mkt_enlaces e on e.slug = m.enlace_slug and e.empresa_id = m.empresa_id
    where m.empresa_id = eid and m.publicado and norma.p <> ''
      and norma.p in (btrim(regexp_replace(translate(upper(m.cta), 'ÁÉÍÓÚÜ', 'AEIOUU'), '[^A-Z0-9Ñ]+', ' ', 'g')),
        btrim(regexp_replace(translate(upper(coalesce(m.entrega_cfg->>'palabra_clave', '')), 'ÁÉÍÓÚÜ', 'AEIOUU'), '[^A-Z0-9Ñ]+', ' ', 'g')))
    order by m.actualizado desc limit 1)
  select jsonb_build_object('id', id, 'cta', cta, 'nombre', nombre, 'tipo', tipo, 'promesa', promesa, 'pagina', pagina, 'enlace', enlace,
    'enlace_destino', destino, 'enlace_al_dia', hay_corto and destino = pagina,
    'proveedor', entrega_cfg->>'proveedor', 'auto_publicar', coalesce(entrega_cfg->'auto_publicar' = 'true'::jsonb, false),
    'mensaje_envio', replace(coalesce(entrega_cfg->>'mensaje_envio', ''), '{{enlace}}', enlace), 'instrucciones_ia', coalesce(entrega_cfg->>'instrucciones_ia', ''))
  from l;
$$;
revoke all on function public.mkt_lm_metricas(uuid) from public, anon;
revoke all on function public.mkt_lm_por_palabra(uuid, text) from public, anon;
grant execute on function public.mkt_lm_metricas(uuid), public.mkt_lm_por_palabra(uuid, text) to authenticated, service_role;

alter publication supabase_realtime add table public.mkt_lead_magnet_respuestas;

-- ── 6. Primer lead magnet: DULCE (/lm/dulce) ──────────────────────────────────────────────────────────────────────
-- La fila ya existía (nombre, enlace y estado del calendario): eso no se toca. /l/dulce tampoco: se cambia desde el panel al revisarlo.
insert into public.mkt_lead_magnets (empresa_id, id, cta, estado, nombre, slug, enlace_slug, tipo, promesa, publicado, config, entrega_cfg)
select id, 'DULCE', 'DULCE', 'Listo', 'Tu dulce favorito, sin culpa', 'dulce', 'dulce', 'hibrido_2_pasos',
  'Cómo perder peso incluyendo tu dulce favorito sin culpa y sin volver a empezar el lunes.', true,
$config${
 "preguntas": [
  {
   "id": "dulce",
   "titulo": "¿Qué dulce te cuesta más dejar?",
   "opciones": [
    {
     "id": "chocolate",
     "t": "Chocolate",
     "ico": "🍫",
     "texto": "chocolate"
    },
    {
     "id": "helado",
     "t": "Helado",
     "ico": "🍦",
     "texto": "helado"
    },
    {
     "id": "bolleria",
     "t": "Bollería o galletas",
     "ico": "🥐",
     "texto": "bollería o galletas"
    },
    {
     "id": "postre",
     "t": "Postre casero o tarta",
     "ico": "🍰",
     "texto": "postre casero o tarta"
    },
    {
     "id": "otro",
     "t": "Otro",
     "ico": "✏️",
     "texto": "mi dulce favorito",
     "libre": true
    }
   ]
  },
  {
   "id": "despues",
   "titulo": "Cuando te lo comes, ¿qué suele pasar después?",
   "opciones": [
    {
     "id": "compensar",
     "t": "Quito la cena o como menos al día siguiente"
    },
    {
     "id": "arruinado",
     "t": "Pienso «ya lo arruiné» y sigo comiendo mal"
    },
    {
     "id": "culpa",
     "t": "Me siento culpable y vuelvo a empezar el lunes"
    },
    {
     "id": "parar",
     "t": "Me cuesta parar en un solo trozo"
    }
   ]
  }
 ],
 "resultado": {
  "titulo": "Tu día con {{dulce}}, sin culpa",
  "intro": "Un día normal, con comida de verdad y con tu dulce dentro. Puedes hacerlo hoy mismo.",
  "bloques": [
   {
    "id": "igual",
    "titulo": "Lo que mantienes igual",
    "texto": "Tus tres comidas, completas y que te llenen. El dulce no se paga quitando comida.",
    "puntos": [
     {
      "t": "Desayuno",
      "d": "Algo con proteína y fruta. Por ejemplo, yogur natural con fruta y avena, o tostada con huevos."
     },
     {
      "t": "Comida",
      "d": "Medio plato de verdura, una buena ración de pollo, pescado, huevos o legumbre, y tu patata, arroz o pan."
     },
     {
      "t": "Cena",
      "d": "Se cena siempre. Tortilla con ensalada, o pescado con verduras. Ni la quitas ni la recortas por haber comido dulce."
     }
    ]
   },
   {
    "id": "dulce",
    "titulo": "Tu momento dulce",
    "segun": "dulce",
    "variantes": {
     "chocolate": {
      "texto": "2 o 3 onzas del chocolate que más te gusta, justo después de comer. Las sacas, guardas la tableta y te las tomas en la mesa, sin el móvil delante."
     },
     "helado": {
      "texto": "Una bola o un helado individual, de postre de la comida. Servido en un bol, no directamente de la tarrina, y en la mesa, sin el móvil delante."
     },
     "bolleria": {
      "texto": "Una pieza de bollería o 3 o 4 galletas, en la merienda. Las pones en un plato, guardas el paquete y te las tomas en la mesa, sin el móvil delante."
     },
     "postre": {
      "texto": "Un trozo normal, el que le servirías a un invitado, de postre de la comida. Te lo sirves en un plato, guardas el resto y lo disfrutas en la mesa."
     },
     "otro": {
      "texto": "Una ración normal de {{dulce}}, de postre de la comida. Te la sirves en un plato, guardas el resto y la disfrutas en la mesa, sin el móvil delante."
     }
    }
   },
   {
    "id": "ajuste",
    "titulo": "El único ajuste de ese día",
    "estilo": "destacado",
    "segun": "dulce",
    "variantes": {
     "chocolate": {
      "texto": "El chocolate ocupa el sitio del postre o del picoteo de la tarde. No se suma a lo de siempre: se cambia por ello. Todo lo demás, igual."
     },
     "helado": {
      "texto": "El helado ocupa el sitio del postre de ese día. No se suma a lo de siempre: se cambia por ello. Todo lo demás, igual."
     },
     "bolleria": {
      "texto": "Esa es tu merienda. La acompañas de un yogur natural para quedarte con el hambre resuelta, y ese día no hay otro picoteo por la tarde. Todo lo demás, igual."
     },
     "postre": {
      "texto": "En esa comida te sirves un poco menos de pan, arroz, pasta o patata y algo más de verdura. Solo en esa comida. Todo lo demás, igual."
     },
     "otro": {
      "texto": "Ocupa el sitio del postre o de la merienda de ese día. No se suma a lo de siempre: se cambia por ello. Todo lo demás, igual."
     }
    }
   },
   {
    "id": "kilos",
    "titulo": "¿Y así se siguen bajando kilos?",
    "texto": "Sí, porque los kilos no dependen de un dulce. Dependen de lo que haces la mayoría de los días. Un día con {{dulce}} y tus tres comidas en su sitio sigue siendo un buen día."
   },
   {
    "id": "conciencia",
    "titulo": "Lo que de verdad te frena",
    "estilo": "conciencia",
    "segun": "despues",
    "variantes": {
     "compensar": {
      "titulo": "El problema no es el dulce, es lo que quitas después",
      "texto": "Me has dicho que después quitas la cena o comes menos al día siguiente. Parece lógico, pero llegas con más hambre, piensas más en comida y es más fácil que se repita.\n\nEncajar un dulce se resuelve en 2 minutos: lo acabas de hacer. Salir del bucle de culpa, restricción y abandono es otra cosa, y es lo que trabajamos juntos."
     },
     "arruinado": {
      "titulo": "Un dulce no arruina nada. El «ya que» sí te frena",
      "texto": "Me has dicho que piensas «ya lo arruiné» y sigues comiendo mal. El dulce fueron 5 minutos. Lo que pesa es el resto del día, o de la semana, que viene detrás de ese pensamiento.\n\nEncajar un dulce se resuelve en 2 minutos: lo acabas de hacer. Salir del bucle de culpa, restricción y abandono es otra cosa, y es lo que trabajamos juntos."
     },
     "culpa": {
      "titulo": "No necesitas otro lunes",
      "texto": "Me has dicho que te sientes culpable y vuelves a empezar el lunes. Cada vez que empiezas de cero, empiezas con más normas y más cansancio. Por eso dura poco, y no es por falta de voluntad.\n\nEncajar un dulce se resuelve en 2 minutos: lo acabas de hacer. Salir del bucle de culpa, restricción y abandono es otra cosa, y es lo que trabajamos juntos."
     },
     "parar": {
      "titulo": "No te falta fuerza de voluntad",
      "texto": "Me has dicho que te cuesta parar en un solo trozo. Suele pasar cuando llegas con mucha hambre o cuando ese dulce lleva días prohibido. Cuanto más te lo prohíbes, más cuesta parar.\n\nEncajar un dulce se resuelve en 2 minutos: lo acabas de hacer. Salir del bucle de culpa, restricción y abandono es otra cosa, y es lo que trabajamos juntos."
     }
    }
   }
  ]
 },
 "casos": {
  "titulo": "Personas que ya han salido de ese bucle",
  "max": 2,
  "auto": true
 },
 "whatsapp": {
  "numero": "34679424382",
  "mensaje": "Carlos, hice el plan con {{dulce}} y quiero perder peso sin vivir a dieta",
  "boton": "Escribir a Carlos por WhatsApp",
  "texto": "Si quieres perder peso sin prohibirte nada y sin volver a empezar cada lunes, escríbeme y lo vemos juntos."
 },
 "pdf": {
  "activo": true,
  "boton": "Descargar mi plan en PDF",
  "titulo": "Tu plan con {{dulce}}"
 }
}$config$::jsonb,
$entrega${
 "proveedor": "zerochats",
 "palabra_clave": "DULCE",
 "mensaje_envio": "¡Hola! Aquí tienes tu plan para perder peso incluyendo tu dulce favorito, sin culpa. Son 2 preguntas y te sale al momento: {{enlace}}",
 "instrucciones_ia": "Quien escribe DULCE quiere dejar de sentirse culpable al comer dulce y perder peso. Envía el enlace y, cuando haya hecho el plan, pregúntale qué dulce eligió y qué le suele pasar después. Habla de kilos, con cercanía y sin juzgar. Si quiere ayuda para salir del bucle de culpa y volver a empezar, propón hablar con Carlos. No des consejos médicos ni inventes casos o cifras.",
 "auto_publicar": false
}$entrega$::jsonb
from public.mkt_empresas where nombre = 'FitManpower'
on conflict (empresa_id, id) do update set slug = excluded.slug, enlace_slug = excluded.enlace_slug, tipo = excluded.tipo, promesa = excluded.promesa,
  publicado = excluded.publicado, config = excluded.config, entrega_cfg = excluded.entrega_cfg, actualizado = now()
where mkt_lead_magnets.slug is null;
