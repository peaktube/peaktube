-- Run expiries, re-vote checks and trending recompute every 15 minutes.
create extension if not exists pg_cron;

select cron.schedule('peaktube-maintenance', '*/15 * * * *', $$select public.run_maintenance()$$);
