-- People whose trial or plan has ended can look at their data but not change
-- it. Row level security already limits everyone to their own rows; this adds
-- "and only while your plan is open" to every write from the app.
--
-- The rule is the same as hasProductAccess() in lib/subscription-access.ts.
-- The users table is left out on purpose: Settings, upgrading and deleting the
-- account must keep working. The server's own jobs (reminders, Stripe, account
-- deletion) run without a signed-in user and are not affected.

CREATE OR REPLACE FUNCTION public.require_open_plan()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM public.users u
    WHERE u.id = v_user_id
      AND (
        u.subscription_status IN ('active', 'past_due')
        OR (u.subscription_status IN ('trial', 'trialing') AND u.trial_ends_at > now())
      )
  ) THEN
    -- PostgREST answers PT402 with HTTP 402, which the app looks for.
    RAISE EXCEPTION 'Your trial or plan has ended. Choose a plan to make changes.'
      USING ERRCODE = 'PT402';
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.require_open_plan() FROM PUBLIC, anon, authenticated;

-- Once per statement, not per row, so an import of 500 clients checks once.
DO $$
DECLARE
  v_table text;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'clients', 'pets', 'jobs', 'job_series', 'routes', 'supplies', 'supply_logs'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS require_open_plan ON public.%I', v_table);
    EXECUTE format(
      'CREATE TRIGGER require_open_plan BEFORE INSERT OR UPDATE OR DELETE ON public.%I '
      'FOR EACH STATEMENT EXECUTE FUNCTION public.require_open_plan()',
      v_table
    );
  END LOOP;
END;
$$;
