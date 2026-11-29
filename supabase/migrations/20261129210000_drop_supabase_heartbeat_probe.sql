-- Legacy anon-SELECT probe replaced by infrastructure_heartbeat_touch (20261129180000_infrastructure_heartbeat.sql).
-- Safe to apply after heartbeat workflow uses POST /rest/v1/rpc/infrastructure_heartbeat_touch.

DROP POLICY IF EXISTS "Anon read heartbeat probe" ON public.supabase_heartbeat_probe;

DROP TABLE IF EXISTS public.supabase_heartbeat_probe CASCADE;