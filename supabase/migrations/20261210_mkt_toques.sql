-- Toques: cada vez que una persona con conversación escribe por una publicación.
--  · comentario: comenta en la publicación con su palabra clave (la de su ficha o la del pie).
--  · dm: escribe la palabra por DM sin comentar; va a la publicación más reciente con esa palabra (hasta 60 días antes).
create or replace view mkt_toques with (security_invoker = true) as
with med as (
  select m.ig_media_id, m.empresa_id, m.publicado,
         coalesce(nullif(upper(translate(p.cta, 'ÁÉÍÓÚáéíóú', 'AEIOUaeiou')), ''), m.cta) as cta
  from mkt_ig_media m left join mkt_piezas p on p.empresa_id = m.empresa_id and p.id = m.pieza_id
  where m.tipo <> 'STORY'
), lead as (
  select * from mkt_leads where excluido is null and canal = 'IG'
), com as (
  select distinct on (l.conv_id, c.ig_media_id) l.empresa_id, l.conv_id, c.ig_media_id, c.at, 'comentario'::text as via
  from mkt_ig_comentarios c
  join lead l on l.empresa_id = c.empresa_id and l.usuario_id = c.usuario_id
  join med on med.ig_media_id = c.ig_media_id
  where med.cta is not null and (' ' || coalesce(c.palabra, '') || ' ') like ('% ' || med.cta || ' %')
  order by l.conv_id, c.ig_media_id, c.at
), dm as (
  select l.empresa_id, l.conv_id, x.ig_media_id, l.primer_at as at, 'dm'::text as via
  from lead l
  cross join lateral (
    select med.ig_media_id from med
    where med.empresa_id = l.empresa_id and med.cta = upper(translate(l.subtipo, 'ÁÉÍÓÚáéíóú', 'AEIOUaeiou'))
      and med.publicado <= l.primer_at and med.publicado > l.primer_at - interval '60 days'
    order by med.publicado desc limit 1
  ) x
  where l.fuente in ('reels', 'anclados') and coalesce(l.subtipo, '') <> ''
    and not exists (select 1 from com where com.conv_id = l.conv_id and com.at between l.primer_at - interval '3 days' and l.primer_at + interval '1 hour')
)
select * from com union all select * from dm;
