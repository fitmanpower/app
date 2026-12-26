-- Plantillas de contrato «con garantía» y «sin garantía»: al cerrar la venta se marca cuál toca y se envía esa.
-- No borra nada. Solo añade una columna y la rellena en las plantillas que ya lo dicen en su nombre.
alter table public.mkt_ctr_plantillas add column if not exists garantia boolean; -- true = con garantía · false = sin ella · vacío = no depende de eso
update public.mkt_ctr_plantillas set garantia = case when nombre ~* '\msin\s+garant' then false when nombre ~* '\mcon\s+garant' then true end
 where garantia is null and nombre ~* '\m(con|sin)\s+garant';
