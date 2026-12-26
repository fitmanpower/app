-- Cada producto lleva vinculados sus contratos (mkt_ctr_plantillas.productos). Deja de haber «con garantía» y «sin garantía» como tipos fijos.
-- No borra nada. Las plantillas sin productos valían para todos los que no tuvieran la suya: se vinculan a esos mismos, para que siga saliendo lo mismo.
-- La columna garantia se queda, pero la app ya no la usa.
update public.mkt_ctr_plantillas t set productos = s.ids
from (
  select a.id, array_agg(p.id order by p.orden, p.id) as ids
  from public.mkt_ctr_plantillas a join public.mkt_productos p on p.empresa_id = a.empresa_id and p.tipo <> 'reserva'
  where a.para = 'cliente' and a.productos = '{}' and not a.archivada
    and not exists (select 1 from public.mkt_ctr_plantillas b where b.empresa_id = a.empresa_id and not b.archivada and b.para = 'cliente' and p.id = any (b.productos)
      and (a.garantia is null or b.garantia is null or b.garantia = a.garantia))
  group by a.id
) s where s.id = t.id;
comment on column public.mkt_ctr_plantillas.productos is 'Productos que usan este contrato. Vacío = en ninguno: solo se envía a mano.';
comment on column public.mkt_ctr_plantillas.garantia is 'Sin uso desde 20270127.';
