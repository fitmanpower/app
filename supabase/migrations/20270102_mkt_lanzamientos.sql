-- Lanzamientos: cada edición de un embudo lleva sus fechas clave y sus variables, y de ahí salen en comunidades, emails y calendarios.
--
--  · mkt_embudo_ediciones.fechas = [{k, nombre, at, tipo: directo|grabado|fecha, min?, url?, url_de?: mano|youtube, titulo?, desc?}]
--    (mismas claves k que las fechas clave de una comunidad: clase_1, clase_2, cierre…).
--  · variables = {clave: texto}. Las del embudo valen para todos sus lanzamientos; las de la edición mandan sobre ellas.
--  · mkt_lanz_vars(edición) = todas ya resueltas: por cada fecha {{fecha_k}}, {{hora_k}}, {{dia_k}}, {{enlace_k}} y {{evento_k}} (añadir al calendario).
--  · {{enlace_k}} es un enlace fijo de la app (/d/<código>/<k>) que lleva a la url que tenga la clase en ese momento: si cambia el directo,
--    lo ya enviado sigue valiendo.
--  · Comunidades: mkt_com_campanas.edicion_id. Un disparador copia fechas y variables a la campaña, así el motor de comunidades no cambia.
--  · Emails: mkt_em_secuencias.embudo_id. Sus fechas del evento son los lanzamientos y cada persona queda apuntada al que capta cuando entra.
--  · Calendarios: mkt_agendas.embudo_id. Cada llamada usa el lanzamiento cuyas clases habían empezado cuando se reservó.
--  · Mover o crear el siguiente = sumar N días a todo, también a las fechas escritas («jueves 14 de enero»), con su mismo formato.
-- No borra ni cambia datos guardados. No toca tablas de otras apps.

-- ─────────────────────────────── fechas escritas
create or replace function public.mkt_fecha_mes(n int) returns text language sql immutable as $$
  select (array['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'])[n];
$$;
create or replace function public.mkt_fecha_dia(d date) returns text language sql immutable as $$
  select (array['lunes','martes','miércoles','jueves','viernes','sábado','domingo'])[extract(isodow from d)::int];
$$;
-- Escribe «nuevo» como estaba «viejo»: MAYÚSCULAS, Primera en mayúscula o minúsculas; y corto (3 letras) si estaba corto.
create or replace function public.mkt_fecha_estilo(nuevo text, viejo text, corto boolean) returns text language sql immutable as $$
  select case when viejo = upper(viejo) then upper(x) when left(viejo, 1) = upper(left(viejo, 1)) then upper(left(x, 1)) || substr(x, 2) else x end
  from (select case when corto then left(nuevo, 3) else nuevo end x) t;
$$;
create or replace function public.mkt_fecha_corta(p text) returns boolean language sql immutable as $$
  select lower(translate(p, 'áéÁÉ', 'aeAE')) not in ('lunes','martes','miercoles','jueves','viernes','sabado','domingo',
    'enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','setiembre','octubre','noviembre','diciembre');
$$;
create or replace function public.mkt_fecha_num_mes(p text) returns int language sql immutable as $$
  select case when lower(left(p, 3)) = 'set' then 9 else array_position(array['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'], lower(left(p, 3))) end;
$$;
-- Día y mes sin año: el año que deja la fecha más cerca de ref. null si esa fecha no existe.
create or replace function public.mkt_fecha_cerca(dia int, mes int, ref date) returns date language plpgsql immutable as $$
declare y int; d date; r date;
begin
  for y in extract(year from ref)::int - 1 .. extract(year from ref)::int + 1 loop
    begin d := make_date(y, mes, dia); exception when others then continue; end;
    if r is null or abs(d - ref) < abs(r - ref) then r := d; end if;
  end loop;
  return r;
end $$;

-- Mueve N días todas las fechas escritas de un texto y las deja con el mismo formato:
--   «Jueves 14 de enero a las 19:00» · «12, 13 y 14 de enero» · «del 28 al 30 ENE» · «14/01» · «14/01/2027» · «2027-01-14» · «el jueves».
-- ref: fecha de la que se fía para saber el año cuando no está escrito. Lo que no es una fecha no se toca.
create or replace function public.mkt_fecha_mover(t text, dias int, ref date) returns text
language plpgsql immutable set search_path = public as $$
declare
  ds constant text := '(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)';
  dc constant text := '(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|lun|mar|mi[eé]|jue|vie|s[aá]b|dom)\M\.?,?\s+(?:d[ií]a\s+)?';
  nd constant text := '(?:3[01]|[12]\d|0?[1-9])\M';
  ms constant text := '(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre|ene|feb|mar|abr|may|jun|jul|ago|sept?|oct|nov|dic)\M';
  item text := '(?:' || dc || ')?' || nd;
  lista text := '(?<![:\d/.,])\m' || item || '(?:(?:\s*[,–-]\s*|,?\s+(?:y|e|o|al?|hasta)\s+)(?:el\s+)?' || item || ')*\s+(?:de\s+)?' || ms || '(?:\.?,?\s+(?:del?\s+)?20\d\d\M)?';
  iso text := '(?<![\d/-])\m20\d\d-[01]\d-[0-3]\d\M';
  nume text := '(?<![\d/])\m(?:' || dc || ')?[0-3]?\d/[01]?\d(?:/(?:20)?\d\d)?\M(?!/)';
  suelto text := '\m' || dc || nd || '(?!\s*(?:h\M|horas\M|:|%|€|euros\M)|[.,]\d)';
  rango text := '\m(?:de\s+)?' || ds || '\s+a\s+' || ds || '\M|\m(?:los|cada|todos los)\s+' || ds || '\M';
  dia text := '\m' || ds || '\M';
  pat text := lista || '|' || iso || '|' || nume || '|' || suelto || '|' || rango || '|' || dia;
  resto text := t; sal text := ''; m text; pos int; x text[]; toks text[]; i int;
  f date; g date; sig date; yy int; mes int; mm text; r text; w text; n int; cola text;
begin
  if t is null or coalesce(dias, 0) = 0 then return t; end if;
  ref := coalesce(ref, (now() at time zone 'Europe/Madrid')::date);
  loop
    pos := regexp_instr(resto, pat, 1, 1, 0, 'i');
    exit when coalesce(pos, 0) = 0;
    m := regexp_substr(resto, pat, 1, 1, 'i');
    -- Las comprobaciones «hacia atrás» necesitan ver lo de antes: por eso se avanza sobre el texto y no se recorta el principio de más.
    sal := sal || left(resto, pos - 1); cola := substr(resto, pos + length(m)); r := null;
    if m ~ '^20\d\d-' then
      begin r := to_char(m::date + dias, 'YYYY-MM-DD'); exception when others then r := m; end;
    elsif m ~ '\d/\d' then
      x := regexp_match(m, '^(.*?)(\d{1,2})/(\d{1,2})(?:/(\d{2,4}))?$');
      begin
        f := case when x[4] is null then mkt_fecha_cerca(x[2]::int, x[3]::int, ref) else make_date(case when length(x[4]) = 2 then 2000 else 0 end + x[4]::int, x[3]::int, x[2]::int) end;
      exception when others then f := null; end;
      -- Sin año ni día de la semana, solo cuenta si cae cerca del lanzamiento: «24/7» o «1/2» no son fechas.
      if f is null or (x[4] is null and (abs(f - ref) > 120 or m in ('24/7', '1/2'))) then r := m;
      else
        g := f + dias; w := substring(x[1] from '^[[:alpha:]]+');
        r := case when w is null then '' else mkt_fecha_estilo(mkt_fecha_dia(g), w, mkt_fecha_corta(w)) || substr(x[1], length(w) + 1) end
          || case when length(x[2]) = 2 then to_char(g, 'DD') else extract(day from g)::text end || '/' || case when length(x[3]) = 2 then to_char(g, 'MM') else extract(month from g)::text end
          || case when x[4] is null then '' when length(x[4]) = 2 then '/' || to_char(g, 'YY') else '/' || to_char(g, 'YYYY') end;
      end if;
    elsif m ~* ('\d\s+(?:de\s+)?' || ms) then
      x := regexp_match(m, '^(.*\d)(\s+(?:de\s+)?)(' || ms || ')(?:(\.?,?\s+(?:del?\s+)?)(20\d\d))?$', 'i');
      mm := x[3]; mes := mkt_fecha_num_mes(mm); yy := x[5]::int; r := '';
      -- Trozos: (texto de antes)(número), de atrás hacia delante, para saber si un día de la lista cae ya en otro mes.
      select array_agg(q[1] order by o), count(*) into toks, n from regexp_matches(x[1], '(\D*\d{1,2})', 'g') with ordinality as z(q, o);
      sig := null;
      for i in reverse n .. 1 loop
        w := substring(toks[i] from '\d{1,2}$');
        begin
          if sig is null then f := case when yy is null then mkt_fecha_cerca(w::int, mes, ref) else make_date(yy, mes, w::int) end;
          else   -- «28 al 3 de febrero»: un número mayor que el siguiente es del mes anterior
            f := (date_trunc('month', sig) - case when w::int > extract(day from sig) then interval '1 month' else interval '0' end)::date + w::int - 1; end if;
        exception when others then f := null; end;
        if f is null then r := null; exit; end if;
        g := f + dias;
        r := regexp_replace(left(toks[i], length(toks[i]) - length(w)), '^((?:\s*[,–-]\s*|,?\s+(?:y|e|o|al?|hasta)\s+)?(?:el\s+)?)(.*)$', '\1', 'i')
          || (select case when d is null then coalesce(z, '') else mkt_fecha_estilo(mkt_fecha_dia(g), d, mkt_fecha_corta(d)) || substr(z, length(d) + 1) end
                from (select z, substring(z from '^[[:alpha:]]+') d from (select regexp_replace(left(toks[i], length(toks[i]) - length(w)), '^((?:\s*[,–-]\s*|,?\s+(?:y|e|o|al?|hasta)\s+)?(?:el\s+)?)(.*)$', '\2', 'i') z) a) b)
          || case when length(w) = 2 and w like '0%' then to_char(g, 'DD') else extract(day from g)::text end
          || case when sig is null then x[2] || mkt_fecha_estilo(mkt_fecha_mes(extract(month from g)::int), mm, mkt_fecha_corta(mm)) || case when yy is null then '' else x[4] || extract(year from g)::text end
                  when extract(month from g) <> extract(month from sig + dias) then x[2] || mkt_fecha_estilo(mkt_fecha_mes(extract(month from g)::int), mm, mkt_fecha_corta(mm)) else '' end
          || r;
        sig := f;
      end loop;
      r := coalesce(r, m);
    elsif m ~* ('^' || dc || '\d{1,2}$') then   -- «jueves 14»: solo si ese día cayó de verdad en ese día de la semana, cerca del lanzamiento
      w := substring(m from '^[[:alpha:]]+'); n := substring(m from '\d{1,2}$')::int;
      select d::date into f from generate_series(ref - 21, ref + 21, interval '1 day') d
        where extract(day from d) = n and left(translate(mkt_fecha_dia(d::date), 'áé', 'ae'), 3) = left(translate(lower(w), 'áé', 'ae'), 3) order by abs(d::date - ref) limit 1;
      if f is null then   -- «jueves, 3 clases»: se mueve el día de la semana y el número se queda
        r := mkt_fecha_mover(w, dias, ref) || substr(m, length(w) + 1);
      else
        g := f + dias;
        r := mkt_fecha_estilo(mkt_fecha_dia(g), w, mkt_fecha_corta(w)) || substr(m, length(w) + 1, length(m) - length(w) - length(substring(m from '\d{1,2}$'))) || extract(day from g)::text;
      end if;
    elsif m ~* '\s' then r := m;               -- «lunes a viernes», «los jueves»: es una costumbre, no una fecha
    else                                       -- «el jueves»
      n := array_position(array['lun','mar','mie','jue','vie','sab','dom'], left(translate(lower(m), 'áé', 'ae'), 3));
      r := mkt_fecha_estilo(mkt_fecha_dia(date '2024-01-01' + (n - 1 + dias % 7 + 7) % 7), m, false);   -- 1-ene-2024 fue lunes
    end if;
    sal := sal || r; resto := cola;
  end loop;
  return sal || resto;
end $$;

-- Si algo de esto no cuadra, la migración se para aquí y no cambia nada.
do $$ declare c record; r text; begin
  for c in select * from (values
    ('Jueves 14 de enero a las 19:00', 7, 'Jueves 21 de enero a las 19:00'), ('jueves, 14 de enero de 2027', 21, 'jueves, 4 de febrero de 2027'), ('JUE 14 ENE', 1, 'VIE 15 ENE'),
    ('12, 13 y 14 de enero', 7, '19, 20 y 21 de enero'), ('Del martes 26 al jueves 28 de enero', 7, 'Del martes 2 al jueves 4 de febrero'), ('del 26 al 28 de enero', 5, 'del 31 de enero al 2 de febrero'),
    ('14/01 y 15/1/27', 7, '21/01 y 22/1/27'), ('2027-01-14', 7, '2027-01-21'), ('Atención 24/7, 1/2 hora', 7, 'Atención 24/7, 1/2 hora'), ('nos vemos el jueves', 1, 'nos vemos el viernes'),
    ('de lunes a viernes', 1, 'de lunes a viernes'), ('el jueves 14 a las 19:00', 7, 'el jueves 21 a las 19:00'), ('el jueves 19:00', 7, 'el jueves 19:00'), ('jueves, 3 clases', 7, 'jueves, 3 clases'),
    ('Diciembre 2026', 7, 'Diciembre 2026'), ('997 € hasta el domingo 17 de enero', 7, '997 € hasta el domingo 24 de enero'), ('miércoles 30 de diciembre', 7, 'miércoles 6 de enero'), ('30 dic. 2026', 7, '6 ene. 2027'),
    ('Webinar (14/01)', 7, 'Webinar (21/01)'), ('19:30, 14 de enero', 7, '19:30, 21 de enero'), ('sábado 16 y domingo 17 de enero', 7, 'sábado 23 y domingo 24 de enero')) v(t, d, e) loop
    r := mkt_fecha_mover(c.t, c.d, '2027-01-12');
    if r is distinct from c.e then raise exception 'mkt_fecha_mover(%, %) = % y debería ser %', c.t, c.d, r, c.e; end if;
  end loop;
end $$;

-- ─────────────────────────────── tablas
create or replace function public.mkt_lanz_codigo() returns text language sql volatile as $$ select substr(replace(gen_random_uuid()::text, '-', ''), 1, 7); $$;
alter table public.mkt_embudos add column if not exists variables jsonb not null default '{}';
alter table public.mkt_embudos add column if not exists lanz jsonb not null default '{}';          -- {auto, cada (días), delante (cuántos preparados), error}
alter table public.mkt_embudos add column if not exists codigo text not null default public.mkt_lanz_codigo();
alter table public.mkt_embudo_ediciones add column if not exists fechas jsonb not null default '[]';
alter table public.mkt_embudo_ediciones add column if not exists variables jsonb not null default '{}';
alter table public.mkt_embudo_ediciones add column if not exists codigo text not null default public.mkt_lanz_codigo();
alter table public.mkt_embudo_ediciones add column if not exists origen_id uuid;                    -- lanzamiento del que se copió
create unique index if not exists mkt_embudos_codigo on public.mkt_embudos (codigo);
create unique index if not exists mkt_embudo_ediciones_codigo on public.mkt_embudo_ediciones (codigo);

alter table public.mkt_com_campanas add column if not exists edicion_id uuid references public.mkt_embudo_ediciones(id) on delete set null;
alter table public.mkt_com_campanas add column if not exists vars_embudo jsonb not null default '{}';   -- las que vienen del embudo (las que no coinciden son propias)
alter table public.mkt_com_campanas add column if not exists lanz_at timestamptz;                      -- al cambiarlo se vuelven a copiar fechas y variables
create index if not exists mkt_com_campanas_edicion on public.mkt_com_campanas (edicion_id) where edicion_id is not null;
alter table public.mkt_em_secuencias add column if not exists embudo_id uuid references public.mkt_embudos(id) on delete set null;
grant insert (embudo_id), update (embudo_id) on public.mkt_em_secuencias to authenticated;
alter table public.mkt_em_inscritos add column if not exists edicion_id uuid references public.mkt_embudo_ediciones(id) on delete set null;
create index if not exists mkt_em_inscritos_edicion on public.mkt_em_inscritos (edicion_id) where edicion_id is not null;
alter table public.mkt_agendas add column if not exists embudo_id uuid references public.mkt_embudos(id) on delete set null;

-- ─────────────────────────────── leer un lanzamiento
-- N días después a la misma hora de Madrid (también si cambia la hora de invierno o verano por medio).
create or replace function public.mkt_lanz_ts(t timestamptz, dias int) returns timestamptz language sql stable as $$
  select ((t at time zone 'Europe/Madrid') + make_interval(days => dias)) at time zone 'Europe/Madrid';
$$;
create or replace function public.mkt_lanz_iso(t timestamptz) returns text language sql stable as $$ select to_char(t at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'); $$;
create or replace function public.mkt_lanz_txt(t timestamptz) returns text language sql stable as $$
  select mkt_fecha_dia(l::date) || ' ' || extract(day from l) || ' de ' || mkt_fecha_mes(extract(month from l)::int) || ', ' || to_char(l, 'HH24:MI') from (select t at time zone 'Europe/Madrid' l) x;
$$;
-- Cuándo empieza a entregar: la primera clase (o la primera fecha, si no hay clases).
create or replace function public.mkt_lanz_primera(fs jsonb) returns timestamptz language sql stable as $$
  select coalesce(min(a) filter (where tp in ('directo', 'grabado')), min(a)) from (select nullif(x->>'at', '')::timestamptz a, x->>'tipo' tp from jsonb_array_elements(fs) x) y;
$$;
create or replace function public.mkt_lanz_fecha(ed uuid, clave text) returns timestamptz language sql stable set search_path = public as $$
  select nullif(x->>'at', '')::timestamptz from mkt_embudo_ediciones e, jsonb_array_elements(e.fechas) x where e.id = ed and x->>'k' = clave limit 1;
$$;
-- {{clave}} → su valor. Las que no existen se dejan como están.
create or replace function public.mkt_lanz_texto(t text, v jsonb) returns text language plpgsql immutable as $$
declare k text;
begin
  for k in select distinct lower(m[1]) from regexp_matches(coalesce(t, ''), '\{\{\s*([a-z0-9_]+)\s*\}\}', 'gi') m loop
    if v ? k then t := regexp_replace(t, '\{\{\s*' || k || '\s*\}\}', replace(v->>k, '\', '\\'), 'gi'); end if;
  end loop;
  return t;
end $$;
create or replace function public.mkt_lanz_vars(ed uuid) returns jsonb language plpgsql stable set search_path = public as $$
declare e mkt_embudo_ediciones; r jsonb; p jsonb := '{}'; f record; l timestamp; base text;
begin
  select * into e from mkt_embudo_ediciones where id = ed;
  if not found then return '{}'; end if;
  base := coalesce((select nullif(rtrim(base_url, '/'), '') from mkt_com_ajustes where empresa_id = e.empresa_id), 'https://team.fitmanpower.com') || '/d/' || e.codigo || '/';
  r := jsonb_build_object('lanzamiento', e.nombre);
  for f in select x->>'k' k, x->>'tipo' tipo, nullif(x->>'url', '') url, nullif(x->>'at', '')::timestamptz at from jsonb_array_elements(e.fechas) x where nullif(x->>'at', '') is not null loop
    l := f.at at time zone 'Europe/Madrid';
    r := r || jsonb_build_object('fecha_' || f.k, mkt_fecha_dia(l::date) || ' ' || extract(day from l) || ' de ' || mkt_fecha_mes(extract(month from l)::int), 'dia_' || f.k, mkt_fecha_dia(l::date),
      'hora_' || f.k, to_char(l, 'HH24:MI'), 'evento_' || f.k, base || f.k || '/evento');
    if f.tipo in ('directo', 'grabado') or f.url is not null then r := r || jsonb_build_object('enlace_' || f.k, base || f.k); end if;
  end loop;
  select variables into p from mkt_embudos where id = e.embudo_id;
  p := coalesce(p, '{}') || e.variables;
  -- Una variable puede llevar otras dentro («{{fecha_clase_1}} y {{fecha_clase_2}}»).
  return r || coalesce((select jsonb_object_agg(k, mkt_lanz_texto(v, (p - k) || r)) from jsonb_each_text(p) z(k, v)), '{}');
end $$;
-- El lanzamiento de alguien que llega en un momento: el último cuyas clases ya habían empezado (hasta 30 días después); si no, el siguiente.
create or replace function public.mkt_lanz_de(emb uuid, cuando timestamptz) returns uuid language sql stable set search_path = public as $$
  select id from (select id, mkt_lanz_primera(fechas) p from mkt_embudo_ediciones where embudo_id = emb and jsonb_array_length(fechas) > 0) x where p is not null
  order by (p <= cuando and p > cuando - interval '30 days') desc, (p > cuando) desc, abs(extract(epoch from p - cuando)) limit 1;
$$;
create or replace function public.mkt_lanz_vars_cita(aid uuid, cuando timestamptz) returns jsonb language sql stable set search_path = public as $$
  select coalesce(mkt_lanz_vars(mkt_lanz_de(a.embudo_id, cuando)), '{}') from mkt_agendas a where a.id = aid and a.embudo_id is not null;
$$;

-- ─────────────────────────────── al guardar un lanzamiento
create or replace function public.mkt_lanz_guardar() returns trigger language plpgsql security definer set search_path = public as $$
declare x jsonb; v text; n int := 0; ult date; ult0 date;
begin
  if jsonb_typeof(new.fechas) <> 'array' or jsonb_typeof(new.variables) <> 'object' or jsonb_array_length(new.fechas) > 40 then raise exception 'Fechas o variables no válidas'; end if;
  if tg_op = 'UPDATE' and new.fechas is not distinct from old.fechas then return new; end if;
  if exists (select 1 from jsonb_array_elements(new.fechas) y where coalesce(y->>'k', '') !~ '^[a-z0-9_]{1,30}$' or (nullif(y->>'at', '')::timestamptz) is null) then raise exception 'Hay una fecha sin rellenar'; end if;
  if (select count(distinct y->>'k') from jsonb_array_elements(new.fechas) y) <> jsonb_array_length(new.fechas) then raise exception 'Hay dos fechas con el mismo nombre'; end if;
  -- El vídeo de cada clase, para las métricas de YouTube (cfg.videos.c1, c2…).
  for x in select y from jsonb_array_elements(new.fechas) y where y->>'tipo' in ('directo', 'grabado') order by (y->>'at')::timestamptz loop
    n := n + 1; v := substring(x->>'url' from '(?:v=|youtu\.be/|/live/|/video/|/shorts/)([A-Za-z0-9_-]{11})');
    if v is not null then new.cfg := new.cfg || jsonb_build_object('videos', coalesce(new.cfg->'videos', '{}') || jsonb_build_object('c' || n, v)); end if;
    ult := ((x->>'at')::timestamptz at time zone 'Europe/Madrid')::date;
  end loop;
  -- La fecha clave de los resultados es la última clase, salvo que se haya puesto otra a mano.
  if tg_op = 'UPDATE' then select max(((y->>'at')::timestamptz at time zone 'Europe/Madrid')::date) into ult0 from jsonb_array_elements(old.fechas) y where y->>'tipo' in ('directo', 'grabado'); end if;
  if ult is not null and (new.fecha_clave is null or new.fecha_clave = ult0) then new.fecha_clave := ult; end if;
  return new;
end $$;
drop trigger if exists mkt_lanz_guardar on public.mkt_embudo_ediciones;
create trigger mkt_lanz_guardar before insert or update of fechas, variables on public.mkt_embudo_ediciones for each row execute function public.mkt_lanz_guardar();

-- Comunidad unida a un lanzamiento: fechas clave, variables y ventana de captación salen de él. Lo propio de la campaña se conserva.
create or replace function public.mkt_lanz_campana() returns trigger language plpgsql security definer set search_path = public as $$
declare e mkt_embudo_ediciones; antes jsonb := '{}'; nv jsonb; w record;
begin
  if new.edicion_id is null then
    if tg_op = 'UPDATE' and old.edicion_id is not null then
      new.vars_embudo := '{}';
      new.hitos := coalesce((select jsonb_agg(h - 'l') from jsonb_array_elements(new.hitos) h), '[]');
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE' then antes := old.vars_embudo; end if;
  nv := new.vars_embudo;
  if tg_op = 'INSERT' or new.edicion_id is distinct from old.edicion_id or new.lanz_at is distinct from old.lanz_at then
    select * into e from mkt_embudo_ediciones where id = new.edicion_id and empresa_id = new.empresa_id;
    if not found then raise exception 'Lanzamiento no encontrado'; end if;
    nv := mkt_lanz_vars(e.id);
    if jsonb_array_length(e.fechas) > 0 then
      new.hitos := (select jsonb_agg(jsonb_build_object('k', x->>'k', 'nombre', x->>'nombre', 'at', x->>'at', 'l', true) order by x->>'at') from jsonb_array_elements(e.fechas) x)
        || coalesce((select jsonb_agg(h) from jsonb_array_elements(case when jsonb_typeof(new.hitos) = 'array' then new.hitos else '[]' end) h
             where coalesce((h->>'l')::boolean, false) is false and not exists (select 1 from jsonb_array_elements(e.fechas) x where x->>'k' = h->>'k')), '[]');
    end if;
    if e.inicio is not null and e.fin is not null then select * into w from mkt_ventana(e); new.capta_desde := w.desde; new.capta_hasta := w.hasta; end if;
  end if;
  new.variables := nv || coalesce((select jsonb_object_agg(k, v) from jsonb_each(coalesce(new.variables, '{}')) z(k, v) where antes->k is distinct from v), '{}');
  new.vars_embudo := nv;
  return new;
end $$;
drop trigger if exists mkt_lanz_campana on public.mkt_com_campanas;
create trigger mkt_lanz_campana before insert or update of edicion_id, lanz_at, variables on public.mkt_com_campanas for each row execute function public.mkt_lanz_campana();

-- Fechas del evento de las secuencias de email de un embudo: un lanzamiento, una fecha. «hasta» = cuándo deja de captar.
create or replace function public.mkt_lanz_eventos(emb uuid) returns jsonb language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('at', mkt_lanz_iso(p), 'edicion', id, 'nombre', nombre,
      'enlace', coalesce((select mkt_lanz_vars(x.id)->>('enlace_' || (f->>'k')) from jsonb_array_elements(fechas) f where (f->>'at')::timestamptz = p limit 1), ''))
      || case when inicio is not null and fin is not null then jsonb_build_object('hasta', mkt_lanz_iso((mkt_ventana(x.e)).hasta)) else '{}'::jsonb end order by p), '[]')
  from (select e, e.id, e.nombre, e.fechas, e.inicio, e.fin, mkt_lanz_primera(e.fechas) p from mkt_embudo_ediciones e where e.embudo_id = emb) x where p > now() - interval '60 days';
$$;
create or replace function public.mkt_lanz_secuencia() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.embudo_id is not null then
    if not exists (select 1 from mkt_embudos where id = new.embudo_id and empresa_id = new.empresa_id) then raise exception 'Embudo no encontrado'; end if;
    new.eventos := mkt_lanz_eventos(new.embudo_id);
    if tg_op = 'INSERT' or old.embudo_id is distinct from new.embudo_id then new.reentrada := 'evento'; end if;
  end if;
  return new;
end $$;
drop trigger if exists mkt_lanz_secuencia on public.mkt_em_secuencias;
create trigger mkt_lanz_secuencia before insert or update of embudo_id, eventos on public.mkt_em_secuencias for each row execute function public.mkt_lanz_secuencia();
create or replace function public.mkt_lanz_agenda() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.embudo_id is not null and not exists (select 1 from mkt_embudos where id = new.embudo_id and empresa_id = new.empresa_id) then raise exception 'Embudo no encontrado'; end if;
  return new;
end $$;
drop trigger if exists mkt_lanz_agenda on public.mkt_agendas;
create trigger mkt_lanz_agenda before insert or update of embudo_id on public.mkt_agendas for each row execute function public.mkt_lanz_agenda();

-- Lleva un lanzamiento a todo lo que está unido a él.
create or replace function public.mkt_lanz_aplicar(ed uuid, movidas boolean default false) returns void language plpgsql security definer set search_path = public as $$
declare e mkt_embudo_ediciones;
begin
  select * into e from mkt_embudo_ediciones where id = ed;
  if not found then return; end if;
  -- «hitos = hitos» hace que también se recoloquen los envíos programados que dependen de ellos (mkt_com_recolocar).
  update mkt_com_campanas set hitos = hitos, lanz_at = clock_timestamp() where edicion_id = ed and estado <> 'archivada';
  update mkt_em_secuencias set eventos = '[]' where embudo_id = e.embudo_id and estado <> 'archivada';   -- el disparador pone las buenas
  update mkt_em_inscritos i set evento_at = (v->>'at')::timestamptz, evento_enlace = nullif(v->>'enlace', '')
    from jsonb_array_elements(mkt_lanz_eventos(e.embudo_id)) v where v->>'edicion' = ed::text and i.edicion_id = ed and i.estado = 'activo';
  -- Quien esperaba a una fecha que se ha movido vuelve a calcular su espera.
  if movidas then
    update mkt_em_inscritos i set espera = false, proximo_at = now() from mkt_em_secuencias s
      where i.edicion_id = ed and i.estado = 'activo' and i.espera and s.id = i.secuencia_id and s.mapa->i.paso->>'modo' = 'evento';
  end if;
end $$;
create or replace function public.mkt_lanz_cambia() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then update mkt_em_secuencias set eventos = '[]' where embudo_id = old.embudo_id and estado <> 'archivada'; return null; end if;
  perform mkt_lanz_aplicar(new.id, tg_op = 'UPDATE' and (select jsonb_agg(x->'at') from jsonb_array_elements(new.fechas) x) is distinct from (select jsonb_agg(x->'at') from jsonb_array_elements(old.fechas) x));
  return null;
end $$;
drop trigger if exists mkt_lanz_cambia on public.mkt_embudo_ediciones;
create trigger mkt_lanz_cambia after insert or delete or update of fechas, variables, nombre, inicio, fin, inicio_hora, fin_hora on public.mkt_embudo_ediciones for each row execute function public.mkt_lanz_cambia();
create or replace function public.mkt_lanz_embudo_cambia() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.variables is distinct from old.variables then
    perform mkt_lanz_aplicar(id) from mkt_embudo_ediciones where embudo_id = new.id and jsonb_array_length(fechas) > 0 and mkt_lanz_primera(fechas) > now() - interval '60 days';
  end if;
  return null;
end $$;
drop trigger if exists mkt_lanz_embudo_cambia on public.mkt_embudos;
create trigger mkt_lanz_embudo_cambia after update of variables on public.mkt_embudos for each row execute function public.mkt_lanz_embudo_cambia();

-- ─────────────────────────────── mover y crear el siguiente
create or replace function public.mkt_lanz_vars_mover(v jsonb, dias int, ref date) returns jsonb language sql immutable as $$
  select coalesce(jsonb_object_agg(k, mkt_fecha_mover(x, dias, ref)), '{}') from jsonb_each_text(coalesce(v, '{}')) z(k, x);
$$;
-- nuevo = es una copia: los directos empiezan sin enlace (el vídeo grabado conserva el suyo). Al mover, se olvida el directo leído de YouTube.
create or replace function public.mkt_lanz_fechas_mover(fs jsonb, dias int, nuevo boolean) returns jsonb language sql stable as $$
  select coalesce(jsonb_agg((case when x->>'tipo' = 'directo' and (nuevo or x->>'url_de' = 'youtube') then x - 'url' - 'url_de' else x end)
      || jsonb_build_object('at', mkt_lanz_iso(mkt_lanz_ts((x->>'at')::timestamptz, dias)))
      || case when x ? 'titulo' then jsonb_build_object('titulo', mkt_fecha_mover(x->>'titulo', dias, (x->>'at')::timestamptz::date)) else '{}'::jsonb end
      || case when x ? 'desc' then jsonb_build_object('desc', mkt_fecha_mover(x->>'desc', dias, (x->>'at')::timestamptz::date)) else '{}'::jsonb end order by o), '[]')
  from jsonb_array_elements(fs) with ordinality z(x, o);
$$;
create or replace function public.mkt_lanz_clases_mover(cfg jsonb, dias int) returns jsonb language sql immutable as $$
  select case when jsonb_typeof(cfg->'clases') = 'object' then cfg || jsonb_build_object('clases', (select coalesce(jsonb_object_agg(k, case when v ~ '^\d{4}-\d\d-\d\d' then to_char(left(v, 10)::date + dias, 'YYYY-MM-DD') || substr(v, 11) else v end), '{}') from jsonb_each_text(cfg->'clases') z(k, v))) else cfg end;
$$;
create or replace function public.mkt_lanz_reglas_mover(rs jsonb, dias int, nuevo boolean) returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(case when nuevo or nullif(r->>'hecho_at', '') is null then (r - 'hecho_at') || case when r->>'cuando' = 'fecha' and nullif(r->>'at', '') is not null
      then jsonb_build_object('at', mkt_lanz_iso(mkt_lanz_ts((r->>'at')::timestamptz, dias))) else '{}'::jsonb end else r end order by o), '[]')
  from jsonb_array_elements(case when jsonb_typeof(rs) = 'array' then rs else '[]' end) with ordinality z(r, o);
$$;
-- Las fechas clave propias de una campaña (las del lanzamiento las pone su disparador).
create or replace function public.mkt_lanz_hitos_mover(hs jsonb, dias int) returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(case when nullif(h->>'at', '') is null or coalesce((h->>'l')::boolean, false) then h else h || jsonb_build_object('at', mkt_lanz_iso(mkt_lanz_ts((h->>'at')::timestamptz, dias))) end order by o), '[]')
  from jsonb_array_elements(case when jsonb_typeof(hs) = 'array' then hs else '[]' end) with ordinality z(h, o);
$$;
create or replace function public.mkt_lanz_propias(c mkt_com_campanas) returns jsonb language sql stable as $$
  select coalesce(jsonb_object_agg(k, v), '{}') from jsonb_each(coalesce(c.variables, '{}')) z(k, v) where c.vars_embudo->k is distinct from v;
$$;
create or replace function public.mkt_lanz_ref(c mkt_com_campanas) returns date language sql stable as $$
  select coalesce((select min((h->>'at')::timestamptz)::date from jsonb_array_elements(case when jsonb_typeof(c.hitos) = 'array' then c.hitos else '[]' end) h where nullif(h->>'at', '') is not null), now()::date);
$$;

-- Copia una comunidad con todo movido N días. ed = lanzamiento de la copia (null = suelta). Sin grupos.
create or replace function public.mkt_com_copiar(cid uuid, dias integer, nuevo_nombre text, ed uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare c mkt_com_campanas; nid uuid; nom text; ref date;
begin
  select * into c from mkt_com_campanas where id = cid;
  if not found then raise exception 'Campaña no encontrada'; end if;
  ref := mkt_lanz_ref(c); nom := nullif(trim(nuevo_nombre), '');
  if nom is null then
    nom := mkt_fecha_mover(c.nombre, dias, ref);
    if nom = c.nombre then nom := c.nombre || ' (' || to_char(ref + dias, 'DD/MM') || ')'; end if;
  end if;
  insert into mkt_com_campanas (empresa_id, tipo, nombre, slug, estado, tope, numero, hitos, variables, auto, secuencia, serie_id, capta_desde, capta_hasta, origen_id, deep_linking_enabled, edicion_id)
  values (c.empresa_id, c.tipo, nom,
          trim(both '-' from left(regexp_replace(lower(translate(nom, 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunaeiouun')), '[^a-z0-9]+', '-', 'g'), 40)) || '-' || substr(md5(random()::text), 1, 4),
          'activa', c.tope, c.numero,
          case when ed is null then (select coalesce(jsonb_agg(h - 'l'), '[]') from jsonb_array_elements(mkt_lanz_hitos_mover((select jsonb_agg(h - 'l') from jsonb_array_elements(c.hitos) h), dias)) h)
               else (select coalesce(jsonb_agg(h), '[]') from jsonb_array_elements(mkt_lanz_hitos_mover(c.hitos, dias)) h where coalesce((h->>'l')::boolean, false) is false) end,
          mkt_lanz_vars_mover(case when ed is null then c.variables else mkt_lanz_propias(c) end, dias, ref),
          jsonb_build_object('reglas', mkt_lanz_reglas_mover(c.auto->'reglas', dias, true)) || case when jsonb_typeof(c.auto->'grupo') = 'object' then jsonb_build_object('grupo', c.auto->'grupo') else '{}'::jsonb end,
          c.secuencia, c.serie_id, mkt_lanz_ts(c.capta_desde, dias), mkt_lanz_ts(c.capta_hasta, dias), c.id, c.deep_linking_enabled, ed)
  returning id into nid;
  update mkt_com_campanas set auto = coalesce(auto, '{}') || jsonb_build_object('siguiente_id', nid) where id = cid;
  perform mkt_com_log_add(c.empresa_id, 'info', 'auto', format('Campaña «%s» copiada con las fechas movidas %s días.', c.nombre, dias), jsonb_build_object('campana', cid, 'nueva', nid));
  return nid;
end $$;

create or replace function public.mkt_lanz_crear_int(ed uuid, dias int, nuevo_nombre text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare e mkt_embudo_ediciones; b mkt_embudos; nid uuid; p timestamptz; np timestamptz; nom text; c mkt_com_campanas; sid uuid; pid uuid; r jsonb;
begin
  if dias is null or dias < 1 or dias > 400 then raise exception 'Elige entre 1 y 400 días'; end if;
  select * into e from mkt_embudo_ediciones where id = ed;
  select * into b from mkt_embudos where id = e.embudo_id for update;   -- de uno en uno: dos clics no crean dos
  p := mkt_lanz_primera(e.fechas);
  if p is null then raise exception 'Pon antes las fechas de este lanzamiento'; end if;
  np := mkt_lanz_ts(p, dias);
  if exists (select 1 from mkt_embudo_ediciones where embudo_id = b.id and mkt_lanz_primera(fechas) = np) then raise exception 'Ya hay un lanzamiento que empieza el %', mkt_lanz_txt(np); end if;
  nom := nullif(trim(nuevo_nombre), '');
  if nom is null then
    nom := mkt_fecha_mover(e.nombre, dias, p::date);
    if nom = e.nombre then nom := b.edicion_nombre || ' ' || extract(day from np at time zone 'Europe/Madrid') || ' ' || left(mkt_fecha_mes(extract(month from np at time zone 'Europe/Madrid')::int), 3); end if;
  end if;
  insert into mkt_embudo_ediciones (embudo_id, empresa_id, nombre, inicio, fin, inicio_hora, fin_hora, fecha_clave, fechas, variables, cfg, origen_id)
  values (e.embudo_id, e.empresa_id, nom, e.inicio + dias, e.fin + dias, e.inicio_hora, e.fin_hora, e.fecha_clave + dias, mkt_lanz_fechas_mover(e.fechas, dias, true),
          mkt_lanz_vars_mover(e.variables, dias, p::date), mkt_lanz_clases_mover(e.cfg - 'videos' - 'notas' - 'sendflow', dias), e.id)
  returning id into nid;
  for c in select * from mkt_com_campanas where edicion_id = ed and estado <> 'archivada' loop
    -- Encadenadas necesitan un enlace fijo que lleve siempre a la que capta.
    if c.serie_id is null then
      insert into mkt_com_series (empresa_id, nombre, slug) values (c.empresa_id, b.nombre,
        trim(both '-' from left(regexp_replace(lower(translate(b.nombre, 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunaeiouun')), '[^a-z0-9]+', '-', 'g'), 40)) || '-' || substr(md5(random()::text), 1, 4)) returning id into sid;
      update mkt_com_campanas set serie_id = sid where id = c.id;
    end if;
    pid := mkt_com_copiar(c.id, dias, null, nid);
  end loop;
  return nid;
end $$;

-- Paso «Crear la siguiente campaña» de una comunidad: si va unida a un lanzamiento, crea el lanzamiento entero (o usa el que ya esté creado).
create or replace function public.mkt_com_duplicar_int(cid uuid, dias integer, nuevo_nombre text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare c mkt_com_campanas; sig uuid;
begin
  select * into c from mkt_com_campanas where id = cid;
  if not found then raise exception 'Campaña no encontrada'; end if;
  if c.edicion_id is null then return mkt_com_copiar(cid, coalesce(dias, 7), nuevo_nombre, null); end if;
  select id into sig from mkt_com_campanas where origen_id = cid and edicion_id is not null order by created_at limit 1;
  if sig is not null then return sig; end if;
  perform mkt_lanz_crear_int(c.edicion_id, coalesce(dias, 7));
  select id into sig from mkt_com_campanas where origen_id = cid and edicion_id is not null order by created_at limit 1;
  return sig;
end $$;
create or replace function public.mkt_com_duplicar(eid uuid, cid uuid, dias integer, nuevo_nombre text default null) returns uuid
language plpgsql security definer set search_path = public as $$
begin
  if not mkt_es_miembro(eid, true) then raise exception 'Sin acceso'; end if;
  if not exists (select 1 from mkt_com_campanas where id = cid and empresa_id = eid) then raise exception 'Campaña no encontrada'; end if;
  return mkt_com_copiar(cid, coalesce(dias, 7), nuevo_nombre, null);
end $$;

create or replace function public.mkt_lanz_crear(ed uuid, dias int, nuevo_nombre text default null) returns uuid language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from mkt_embudo_ediciones where id = ed and mkt_es_miembro(empresa_id, true)) then raise exception 'Sin permiso'; end if;
  return mkt_lanz_crear_int(ed, dias, nuevo_nombre);
end $$;
create or replace function public.mkt_lanz_mover(ed uuid, dias int) returns void language plpgsql security definer set search_path = public as $$
declare e mkt_embudo_ediciones; ref date; c mkt_com_campanas;
begin
  select * into e from mkt_embudo_ediciones where id = ed for update;
  if not found or not mkt_es_miembro(e.empresa_id, true) then raise exception 'Sin permiso'; end if;
  if dias is null or dias = 0 or abs(dias) > 400 then raise exception 'Elige otra fecha'; end if;
  ref := coalesce(mkt_lanz_primera(e.fechas)::date, e.fecha_clave, now()::date);
  update mkt_embudo_ediciones set nombre = mkt_fecha_mover(nombre, dias, ref), inicio = inicio + dias, fin = fin + dias, fecha_clave = fecha_clave + dias,
    fechas = mkt_lanz_fechas_mover(fechas, dias, false), variables = mkt_lanz_vars_mover(variables, dias, ref), cfg = mkt_lanz_clases_mover(cfg, dias), updated_at = now() where id = ed;
  for c in select * from mkt_com_campanas where edicion_id = ed and estado <> 'archivada' loop   -- las del lanzamiento ya van; esto es lo propio de cada comunidad
    update mkt_com_campanas set nombre = mkt_fecha_mover(c.nombre, dias, ref), hitos = mkt_lanz_hitos_mover(c.hitos, dias),
      variables = c.vars_embudo || mkt_lanz_vars_mover(mkt_lanz_propias(c), dias, ref),
      auto = c.auto || jsonb_build_object('reglas', mkt_lanz_reglas_mover(c.auto->'reglas', dias, false)) where id = c.id;
    update mkt_com_envios set programado_at = mkt_lanz_ts(programado_at, dias) where campanas = array[c.id] and estado = 'programado' and hito is null and coalesce(motivo, '') <> 'secuencia';
  end loop;
end $$;
-- Lo que cambiaría al mover (o al crear el siguiente), antes de hacerlo.
create or replace function public.mkt_lanz_vista(ed uuid, dias int) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare e mkt_embudo_ediciones; ref date;
begin
  select * into e from mkt_embudo_ediciones where id = ed;
  if not found or not mkt_es_miembro(e.empresa_id) then raise exception 'Sin permiso'; end if;
  ref := coalesce(mkt_lanz_primera(e.fechas)::date, now()::date);
  return jsonb_build_object(
    'fechas', (select coalesce(jsonb_agg(jsonb_build_object('n', x->>'nombre', 'de', mkt_lanz_txt((x->>'at')::timestamptz), 'a', mkt_lanz_txt(mkt_lanz_ts((x->>'at')::timestamptz, dias))) order by x->>'at'), '[]') from jsonb_array_elements(e.fechas) x),
    'textos', (select coalesce(jsonb_agg(jsonb_build_object('n', t.k, 'de', t.v, 'a', t.a, 'donde', t.d)), '[]') from (
        select k, v, mkt_fecha_mover(v, dias, ref) a, '' d from jsonb_each_text(e.variables) z(k, v)
        union all select k, v, mkt_fecha_mover(v, dias, ref), c.nombre from mkt_com_campanas c, jsonb_each_text(mkt_lanz_propias(c)) z(k, v) where c.edicion_id = ed and c.estado <> 'archivada') t where t.a is distinct from t.v));
end $$;
-- ¿Hay una fecha escrita en este texto? La mueve para enseñar cómo quedaría.
create or replace function public.mkt_lanz_probar(t text, dias int, ref date) returns text language sql stable set search_path = public as $$ select mkt_fecha_mover(left(t, 2000), dias, ref); $$;

-- ─────────────────────────────── solo, cada hora: crear los que falten y avisar de clases sin directo
create or replace function public.mkt_lanz_tick() returns void language plpgsql security definer set search_path = public, net as $$
declare b mkt_embudos; ult record; n int; cada int; d int; f record; vueltas int;
begin
  for b in select * from mkt_embudos where not archivado and (lanz->>'auto')::boolean loop
    begin
      cada := least(greatest(coalesce((b.lanz->>'cada')::int, 7), 1), 90); vueltas := 0;
      loop
        vueltas := vueltas + 1;
        select count(*) into n from mkt_embudo_ediciones where embudo_id = b.id and mkt_lanz_primera(fechas) > now();
        exit when n >= least(greatest(coalesce((b.lanz->>'delante')::int, 2), 1), 8) or vueltas > 8;
        select id, mkt_lanz_primera(fechas) p into ult from mkt_embudo_ediciones where embudo_id = b.id and jsonb_array_length(fechas) > 0 order by 2 desc nulls last limit 1;
        exit when ult.p is null;
        d := cada; while mkt_lanz_ts(ult.p, d) <= now() and d < 400 loop d := d + cada; end loop;   -- tras un parón, sigue en el mismo día de la semana
        perform mkt_lanz_crear_int(ult.id, d);
      end loop;
      if b.lanz ? 'error' then update mkt_embudos set lanz = lanz - 'error' where id = b.id; end if;
    exception when others then update mkt_embudos set lanz = lanz || jsonb_build_object('error', left(sqlerrm, 300)) where id = b.id; end;
  end loop;
  -- Un directo en menos de 24 h y sin enlace: aviso (una vez), también a Slack si las alertas de Comunidades lo tienen puesto.
  for f in select e.id, e.empresa_id, e.nombre, x->>'k' k, x->>'nombre' n, (x->>'at')::timestamptz at from mkt_embudo_ediciones e, jsonb_array_elements(e.fechas) x
    where x->>'tipo' = 'directo' and coalesce(x->>'url', '') = '' and (x->>'at')::timestamptz between now() and now() + interval '24 hours' loop
    if not exists (select 1 from mkt_com_log where empresa_id = f.empresa_id and tipo = 'lanzamiento' and datos->>'edicion' = f.id::text and datos->>'k' = f.k and at > now() - interval '3 days') then
      perform mkt_com_log_add(f.empresa_id, 'aviso', 'lanzamiento', format('«%s» de %s es el %s y aún no hay directo programado en el canal.', f.n, f.nombre, mkt_lanz_txt(f.at)), jsonb_build_object('edicion', f.id, 'k', f.k));
    end if;
  end loop;
  if exists (select 1 from mkt_embudo_ediciones e, jsonb_array_elements(e.fechas) x where x->>'tipo' = 'directo' and coalesce(x->>'url_de', '') <> 'mano'
       and (x->>'at')::timestamptz between now() - interval '3 hours' and now() + interval '30 days') then
    perform net.http_post(url := 'https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-lanzamientos?accion=tick',
      headers := jsonb_build_object('content-type', 'application/json', 'x-sync-key', (select valor from mkt_config where clave = 'sync_key')), body := '{}'::jsonb, timeout_milliseconds := 60000);
  end if;
end $$;
-- Enlace leído de YouTube. Lo puesto a mano no se toca, y si la fecha ha cambiado mientras tanto no se guarda. url null = ya no existe ese directo.
create or replace function public.mkt_lanz_directo(ed uuid, clave text, cuando timestamptz, enlace text) returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update mkt_embudo_ediciones e set fechas = (select jsonb_agg(case when x->>'k' = clave then case when enlace is null then x - 'url' - 'url_de' else x || jsonb_build_object('url', enlace, 'url_de', 'youtube') end else x end order by o) from jsonb_array_elements(e.fechas) with ordinality z(x, o))
    where e.id = ed and exists (select 1 from jsonb_array_elements(e.fechas) x where x->>'k' = clave and x->>'tipo' = 'directo' and (x->>'at')::timestamptz = cuando and coalesce(x->>'url_de', '') <> 'mano' and coalesce(x->>'url', '') is distinct from coalesce(enlace, ''));
  get diagnostics n = row_count; return n > 0;
end $$;

-- ─────────────────────────────── enlaces públicos: /d/<código>/<clase> y /d/<código>/<clase>/evento
-- Código de un lanzamiento, o del embudo: entonces, la clase que toca ahora (la que está en marcha o la próxima; si no hay, la última).
create or replace function public.mkt_lanz_ir(cod text, clave text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare e mkt_embudo_ediciones; x jsonb; v jsonb;
begin
  select * into e from mkt_embudo_ediciones where codigo = cod;
  if not found then
    select d.* into e from mkt_embudo_ediciones d join mkt_embudos b on b.id = d.embudo_id, jsonb_array_elements(d.fechas) y where b.codigo = cod and y->>'k' = clave
      order by ((y->>'at')::timestamptz + make_interval(mins => coalesce((y->>'min')::int, 120)) > now()) desc, abs(extract(epoch from (y->>'at')::timestamptz - now())) limit 1;
    if not found then return null; end if;
  end if;
  select y into x from jsonb_array_elements(e.fechas) y where y->>'k' = clave;
  if x is null then return null; end if;
  v := mkt_lanz_vars(e.id);
  return jsonb_build_object('titulo', mkt_lanz_texto(coalesce(nullif(x->>'titulo', ''), (x->>'nombre') || ' · ' || (select nombre from mkt_embudos where id = e.embudo_id)), v), 'desc', mkt_lanz_texto(coalesce(x->>'desc', ''), v), 'at', x->>'at', 'min', coalesce((x->>'min')::int, 90),
    'url', nullif(x->>'url', ''), 'enlace', v->>('enlace_' || clave), 'cuando', mkt_lanz_txt((x->>'at')::timestamptz), 'uid', e.codigo || '-' || clave);
end $$;

-- ─────────────────────────────── emails: cada persona va con su lanzamiento (cambios sobre 20261227_mkt_em_secuencias.sql)
-- Entra en el que capta en ese momento («hasta»), el email lleva las variables de su lanzamiento y las esperas pueden contar desde cualquiera de sus fechas («k»).
drop function if exists public.mkt_em_tomar(uuid, integer);
create or replace function public.mkt_em_evento_sig(evs jsonb) returns jsonb language sql stable as $$
  select x from jsonb_array_elements(evs) x where coalesce(nullif(x->>'hasta', '')::timestamptz, (x->>'at')::timestamptz) > now() order by (x->>'at')::timestamptz limit 1;
$$;
create or replace function public.mkt_em_inscribir(sid uuid, cto uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare s mkt_em_secuencias; ev jsonb; n int;
begin
  select * into s from mkt_em_secuencias where id = sid and estado = 'activa';
  if not found or not exists (select 1 from mkt_em_contactos where id = cto and empresa_id = s.empresa_id and estado = 'activo') then return false; end if;
  ev := mkt_em_evento_sig(s.eventos);
  if s.reentrada = 'una' and exists (select 1 from mkt_em_inscritos where secuencia_id = sid and contacto_id = cto) then return false; end if;
  if s.reentrada = 'evento' then
    if exists (select 1 from mkt_em_inscritos where secuencia_id = sid and contacto_id = cto and evento_at is not distinct from (ev->>'at')::timestamptz) then return false; end if;
    -- Se apunta a la siguiente fecha: deja lo que le quedara de la anterior.
    update mkt_em_inscritos set estado = 'terminado', fin_at = now() where secuencia_id = sid and contacto_id = cto and estado = 'activo';
  end if;
  insert into mkt_em_inscritos (empresa_id, secuencia_id, contacto_id, paso, evento_at, evento_enlace)
  values (s.empresa_id, sid, cto, s.inicio, (ev->>'at')::timestamptz, nullif(ev->>'enlace', '')) on conflict (secuencia_id, contacto_id) where estado = 'activo' do nothing;
  get diagnostics n = row_count;
  return n > 0;
end $$;

create or replace function public.mkt_em_inscribir(sid uuid, cto uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare s mkt_em_secuencias; ev jsonb; n int;
begin
  select * into s from mkt_em_secuencias where id = sid and estado = 'activa';
  if not found or not exists (select 1 from mkt_em_contactos where id = cto and empresa_id = s.empresa_id and estado = 'activo') then return false; end if;
  ev := mkt_em_evento_sig(s.eventos);
  if s.reentrada = 'una' and exists (select 1 from mkt_em_inscritos where secuencia_id = sid and contacto_id = cto) then return false; end if;
  if s.reentrada = 'evento' then
    if exists (select 1 from mkt_em_inscritos where secuencia_id = sid and contacto_id = cto and (evento_at is not distinct from (ev->>'at')::timestamptz or edicion_id = nullif(ev->>'edicion', '')::uuid)) then return false; end if;
    -- Se apunta a la siguiente fecha: deja lo que le quedara de la anterior.
    update mkt_em_inscritos set estado = 'terminado', fin_at = now() where secuencia_id = sid and contacto_id = cto and estado = 'activo';
  end if;
  insert into mkt_em_inscritos (empresa_id, secuencia_id, contacto_id, paso, evento_at, evento_enlace, edicion_id)
  values (s.empresa_id, sid, cto, s.inicio, (ev->>'at')::timestamptz, nullif(ev->>'enlace', ''), (select e.id from mkt_embudo_ediciones e where e.id = nullif(ev->>'edicion', '')::uuid)) on conflict (secuencia_id, contacto_id) where estado = 'activo' do nothing;
  get diagnostics n = row_count;
  return n > 0;
end $$;

create or replace function public.mkt_em_meter_todos(sid uuid, ls uuid[], sg uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare s mkt_em_secuencias; ev jsonb; n int;
begin
  select * into s from mkt_em_secuencias where id = sid and estado = 'activa';
  if not found then return 0; end if;
  ev := mkt_em_evento_sig(s.eventos);
  insert into mkt_em_inscritos (empresa_id, secuencia_id, contacto_id, paso, evento_at, evento_enlace, edicion_id)
  select s.empresa_id, sid, d.id, s.inicio, (ev->>'at')::timestamptz, nullif(ev->>'enlace', ''), (select e.id from mkt_embudo_ediciones e where e.id = nullif(ev->>'edicion', '')::uuid) from mkt_em_destinatarios(s.empresa_id, ls, 'todos', sg) d
  where s.reentrada = 'siempre' or not exists (select 1 from mkt_em_inscritos i where i.secuencia_id = sid and i.contacto_id = d.id
    and (s.reentrada = 'una' or i.evento_at is not distinct from (ev->>'at')::timestamptz or i.edicion_id = nullif(ev->>'edicion', '')::uuid))
  on conflict (secuencia_id, contacto_id) where estado = 'activo' do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.mkt_em_mover(iid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare i mkt_em_inscritos; s mkt_em_secuencias; c mkt_em_contactos; p jsonb; h timestamptz; n int := 0; fin text; v text;
begin
  select * into i from mkt_em_inscritos where id = iid and estado = 'activo' for update;
  if not found then return; end if;
  select * into s from mkt_em_secuencias where id = i.secuencia_id;
  loop
    n := n + 1;
    if n > 60 then raise exception 'La secuencia da vueltas sin ninguna espera'; end if;
    select * into c from mkt_em_contactos where id = i.contacto_id;
    if c.estado <> 'activo' then fin := 'baja'; exit; end if;
    if jsonb_array_length(coalesce(s.salida->'reglas', '[]')) > 0 and mkt_em_cumple(c.id, s.salida, i.entro_at) then fin := 'cumplido'; exit; end if;
    if i.paso is not null and not s.mapa ? i.paso then i.paso := case when s.mapa ? i.siguiente then i.siguiente end; i.espera := false; end if;
    if i.paso is null then fin := 'terminado'; exit; end if;
    p := s.mapa->i.paso; v := nullif(p->>'v', '');
    case p->>'t'
      when 'email' then
        if s.horario and coalesce((p->>'siempre')::boolean, false) is not true then
          h := mkt_em_abre(s.empresa_id);
          if h is not null then i.proximo_at := h; i.siguiente := p->>'sig'; exit; end if;
        end if;
        insert into mkt_em_cola (empresa_id, campana_id, contacto_id, inscrito, prioridad, caduca_at)
        values (s.empresa_id, (p->>'c')::uuid, c.id, i.id, 5, now() + make_interval(hours => greatest(1, coalesce((p->>'caduca')::int, 24)))) on conflict (campana_id, contacto_id, inscrito) do nothing;
        i.paso := p->>'sig';
      when 'espera' then
        if not i.espera then
          h := mkt_em_hasta(p, case when p->>'modo' = 'evento' and p ? 'k' then coalesce(mkt_lanz_fecha(i.edicion_id, p->>'k'), i.evento_at) else i.evento_at end);
          if h is null or (p->>'modo' in ('fecha', 'evento') and h < now() - interval '10 minutes') then i.paso := mkt_em_saltar(s.mapa, p->>'sig'); continue; end if;
          if p->>'modo' = 'condicion' then
            if mkt_em_cumple(c.id, p->'reglas', i.entro_at) then i.paso := p->>'sig'; continue; end if;
            i.hasta_at := h; h := least(h, now() + interval '5 minutes');
          end if;
          if h <= now() then i.paso := p->>'sig'; continue; end if;
          i.espera := true; i.proximo_at := h; i.siguiente := p->>'sig'; exit;
        end if;
        if p->>'modo' = 'condicion' and i.hasta_at > now() and not mkt_em_cumple(c.id, p->'reglas', i.entro_at) then i.proximo_at := least(i.hasta_at, now() + interval '5 minutes'); exit; end if;
        i.espera := false; i.paso := p->>'sig';
      when 'si' then i.paso := case when mkt_em_cumple(c.id, p->'reglas', i.entro_at) then p->>'si' else p->>'no' end;
      when 'ab' then i.paso := case when random() * 100 < coalesce((p->>'pct')::numeric, 50) then p->>'si' else p->>'no' end;
      when 'etiqueta' then
        if v is not null then
          if p->>'donde' = 'crm' then
            update mkt_personas set etiquetas = case when p->>'op' = 'quitar' then array_remove(etiquetas, v) when v = any(coalesce(etiquetas, '{}')) then etiquetas else coalesce(etiquetas, '{}') || v end
              where empresa_id = s.empresa_id and lower(email) = c.email;
          else
            update mkt_em_contactos set etiquetas = case when p->>'op' = 'quitar' then array_remove(etiquetas, v) when v = any(etiquetas) then etiquetas else etiquetas || v end where id = c.id;
          end if;
        end if;
        i.paso := p->>'sig';
      when 'lista' then
        if exists (select 1 from mkt_em_listas where id::text = v and empresa_id = s.empresa_id) then
          update mkt_em_contactos set listas = case when p->>'op' = 'quitar' then array_remove(listas, v::uuid) when v::uuid = any(listas) then listas else listas || v::uuid end where id = c.id;
        end if;
        i.paso := p->>'sig';
      when 'secuencia' then
        if p->>'op' = 'salir' then update mkt_em_inscritos set estado = 'sacado', fin_at = now() where contacto_id = c.id and secuencia_id::text = v and secuencia_id <> s.id and estado = 'activo';
        elsif v is not null and v <> s.id::text and exists (select 1 from mkt_em_secuencias where id::text = v and empresa_id = s.empresa_id) then perform mkt_em_inscribir(v::uuid, c.id); end if;
        i.paso := p->>'sig';
      when 'aviso', 'webhook' then
        if v is not null then insert into mkt_em_salientes (empresa_id, secuencia_id, tipo, destino, datos) values (s.empresa_id, s.id, p->>'t', v,
          jsonb_build_object('secuencia', s.nombre, 'email', c.email, 'nombre', c.nombre, 'etiquetas', c.etiquetas, 'texto', p->>'texto', 'evento_at', i.evento_at)); end if;
        i.paso := p->>'sig';
      when 'ir' then i.paso := case when s.mapa ? v then v end;
      when 'fin' then fin := 'terminado'; exit;
      else i.paso := p->>'sig';
    end case;
  end loop;
  update mkt_em_inscritos set paso = i.paso, siguiente = i.siguiente, espera = i.espera, proximo_at = i.proximo_at, hasta_at = i.hasta_at,
    estado = coalesce(fin, 'activo'), fin_at = case when fin is not null then now() end where id = iid and estado = 'activo';
end $$;

create function public.mkt_em_tomar(eid uuid, n integer)
returns table (id bigint, campana_id uuid, token uuid, email text, nombre text, baja uuid, intentos integer, evento_at timestamptz, evento_enlace text, edicion_id uuid, vars jsonb)
language plpgsql security definer set search_path = public as $$
declare hoy date := (now() at time zone 'Europe/Madrid')::date; libres int; cup int; cogidos int; abierto boolean := mkt_em_abre(eid) is null;
begin
  perform pg_advisory_xact_lock(hashtext('mkt_em' || eid::text));
  cup := mkt_em_cupo(eid);
  libres := least(n, mkt_em_libres(eid));
  if libres <= 0 then return; end if;
  update mkt_em_cola q set estado = 'omitido', error = 'Ya no recibe emails (' || c.estado || ')'
    from mkt_em_contactos c, mkt_em_campanas k
    where q.empresa_id = eid and q.estado = 'pendiente' and c.id = q.contacto_id and k.id = q.campana_id and (k.estado = 'enviando' or k.secuencia_id is not null) and c.estado <> 'activo';
  update mkt_em_cola q set estado = 'omitido', error = 'Salió de la secuencia'
    from mkt_em_inscritos i where q.empresa_id = eid and q.estado = 'pendiente' and q.inscrito = i.id and i.estado in ('cumplido', 'sacado', 'baja');
  return query
  with sel as (
    select q.id from mkt_em_cola q join mkt_em_campanas k on k.id = q.campana_id left join mkt_em_secuencias s on s.id = k.secuencia_id
    where q.empresa_id = eid and q.estado = 'pendiente' and q.proximo_at <= now() and (s.estado = 'activa' or (k.estado = 'enviando' and abierto))
    order by (k.secuencia_id is null), k.programada_at, q.prioridad desc, q.id limit libres for update of q skip locked
  ), up as (
    update mkt_em_cola q set estado = 'enviando', tomado_at = now(), intentos = q.intentos + 1 from sel where q.id = sel.id returning q.*
  ), ins as (
    select i.id, i.evento_at, i.evento_enlace, i.edicion_id from mkt_em_inscritos i where i.id in (select up.inscrito from up)
  ), vs as (   -- una vez por lanzamiento, no por persona
    select x.edicion_id, mkt_lanz_vars(x.edicion_id) v from (select distinct ins.edicion_id from ins where ins.edicion_id is not null) x
  )
  select up.id, up.campana_id, up.token, c.email, c.nombre, c.token, up.intentos, ins.evento_at, ins.evento_enlace, ins.edicion_id, vs.v
    from up join mkt_em_contactos c on c.id = up.contacto_id left join ins on ins.id = up.inscrito left join vs on vs.edicion_id = ins.edicion_id;
  get diagnostics cogidos = row_count;
  if cogidos > 0 then
    insert into mkt_em_dias as d (empresa_id, dia, cupo, enviados) values (eid, hoy, cup, cogidos)
    on conflict (empresa_id, dia) do update set enviados = d.enviados + cogidos;
  end if;
end $$;

-- ─────────────────────────────── quién puede llamar a cada función
do $$ declare f record; begin
  for f in select oid::regprocedure s, proname from pg_proc where pronamespace = 'public'::regnamespace and (proname like 'mkt\_lanz\_%' or proname like 'mkt\_fecha\_%'
      or proname in ('mkt_em_evento_sig', 'mkt_em_inscribir', 'mkt_em_meter_todos', 'mkt_em_mover', 'mkt_em_tomar', 'mkt_com_copiar', 'mkt_com_duplicar_int', 'mkt_com_duplicar')) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.s);
    execute format('grant execute on function %s to service_role', f.s);
    -- vars, texto, primera, codigo y las de fechas se usan con los permisos de quien pregunta (RLS).
    if f.proname in ('mkt_lanz_crear', 'mkt_lanz_mover', 'mkt_lanz_vista', 'mkt_lanz_probar', 'mkt_lanz_vars', 'mkt_lanz_texto', 'mkt_lanz_codigo', 'mkt_com_duplicar') or f.proname like 'mkt\_fecha\_%' then
      execute format('grant execute on function %s to authenticated', f.s);
    elsif f.proname = 'mkt_lanz_ir' then execute format('grant execute on function %s to anon, authenticated', f.s);
    end if;
  end loop;
end $$;

select cron.schedule('mkt-lanzamientos', '9-59/10 * * * *', $$select public.mkt_lanz_tick()$$);
