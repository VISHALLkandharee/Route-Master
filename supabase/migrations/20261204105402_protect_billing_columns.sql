-- ============================================
-- ROUTEMASTER — PROTECT BILLING COLUMNS
-- ============================================
--
-- The "users can update own profile" policy lets a signed-in user update any
-- column of their own row through the public API. Without this guard, anyone
-- could run, from the browser console:
--
--   supabase.from('users').update({ subscription_status: 'active' })
--
-- and use the paid product for free, extend trial_ends_at, or set
-- stripe_customer_id to another customer's id and open that customer's
-- billing portal.
--
-- Billing columns may only be written by the service role (Stripe webhook,
-- checkout route) or by SECURITY DEFINER code (signup trigger, which runs as
-- the function owner). Requests from the public API run as "authenticated" or
-- "anon" and are refused.

CREATE OR REPLACE FUNCTION public.protect_user_billing_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    -- A profile created from the client (onboarding recovery) always starts
    -- as a standard trial, whatever the request asked for.
    NEW.subscription_status := 'trial';
    NEW.trial_ends_at := NOW() + INTERVAL '14 days';
    NEW.stripe_customer_id := NULL;
    NEW.onboarding_completed := FALSE;
    RETURN NEW;
  END IF;

  IF NEW.subscription_status IS DISTINCT FROM OLD.subscription_status
     OR NEW.trial_ends_at IS DISTINCT FROM OLD.trial_ends_at
     OR NEW.stripe_customer_id IS DISTINCT FROM OLD.stripe_customer_id
     OR NEW.email IS DISTINCT FROM OLD.email
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Billing and account fields cannot be changed directly.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS users_protect_billing_columns ON public.users;

CREATE TRIGGER users_protect_billing_columns
  BEFORE INSERT OR UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_user_billing_columns();

-- The subscriptions table is written only by the Stripe webhook.
REVOKE INSERT, UPDATE, DELETE ON TABLE public.subscriptions FROM anon, authenticated;
