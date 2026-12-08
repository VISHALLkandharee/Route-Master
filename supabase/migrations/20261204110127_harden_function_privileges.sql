-- ============================================
-- ROUTEMASTER — HARDEN FUNCTION SETTINGS (Supabase security advisor)
-- ============================================

-- Pin the search path of older trigger functions so they always resolve
-- tables in the expected schemas.
ALTER FUNCTION public.update_updated_at() SET search_path = pg_catalog, public;
ALTER FUNCTION public.check_low_stock() SET search_path = pg_catalog, public;
ALTER FUNCTION public.sync_subscription_status() SET search_path = pg_catalog, public;

-- handle_new_user only runs as the auth.users trigger. It should not be
-- callable through the API (/rest/v1/rpc/handle_new_user).
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
