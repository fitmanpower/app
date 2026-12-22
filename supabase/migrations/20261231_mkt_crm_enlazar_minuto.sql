-- La tarea que enlaza leads con su ficha del CRM pasa del minuto 35 al 54. En el 35 coincidía con otras siete tareas y la base de datos
-- se quedó sin conexiones: falló ella y también mkt-agenda-recordatorios. En el 54 solo están las cuatro que corren cada minuto.
select cron.unschedule('mkt-crm-enlazar') where exists (select 1 from cron.job where jobname = 'mkt-crm-enlazar');
select cron.schedule('mkt-crm-enlazar', '54 * * * *', $$select public.mkt_crm_enlazar(id) from public.mkt_empresas$$);
