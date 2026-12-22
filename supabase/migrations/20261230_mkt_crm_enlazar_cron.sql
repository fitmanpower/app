-- CRM: cada hora (minuto 35, después del script de conversaciones) se crea la ficha de los leads que aún no la tienen.
-- La tarea estaba escrita en 20261214_mkt_crm.sql, pero nunca se llegó a crear en la base de datos.
select cron.unschedule('mkt-crm-enlazar') where exists (select 1 from cron.job where jobname = 'mkt-crm-enlazar');
select cron.schedule('mkt-crm-enlazar', '35 * * * *', $$select public.mkt_crm_enlazar(id) from public.mkt_empresas$$);
