-- ============================================
-- ROUTEMASTER — GETTING PAID FOR EACH VISIT
-- ============================================
--
-- After a visit the user texts the client the total with their own payment
-- links (Venmo, Cash App, PayPal or any https link), then records how the
-- client paid. Money goes straight to the user; Routemaster never handles it.

-- How clients can pay this business. Each one is optional. Only account names
-- are stored: the app builds each link with the visit's amount. The allowed
-- characters keep a saved name from changing the link it is placed in.
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS venmo_username TEXT
    CHECK (venmo_username IS NULL OR venmo_username ~ '^[A-Za-z0-9_-]{1,30}$'),
  ADD COLUMN IF NOT EXISTS cashapp_cashtag TEXT
    CHECK (cashapp_cashtag IS NULL OR cashapp_cashtag ~ '^[A-Za-z0-9_-]{1,30}$'),
  ADD COLUMN IF NOT EXISTS paypal_username TEXT
    CHECK (paypal_username IS NULL OR paypal_username ~ '^[A-Za-z0-9]{1,30}$'),
  ADD COLUMN IF NOT EXISTS payment_url TEXT
    CHECK (payment_url IS NULL OR (payment_url ~* '^https://\S+$' AND length(payment_url) <= 500)),
  -- Visits completed before payments were tracked are not counted as unpaid:
  -- nobody recorded whether they were paid. Existing accounts start tracking
  -- now; new accounts when they sign up.
  ADD COLUMN IF NOT EXISTS payments_tracked_since TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Payment state of each visit. paid_at NULL means not paid (yet).
ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payment_method TEXT
    CHECK (
      payment_method IS NULL
      OR payment_method IN ('cash', 'card', 'venmo', 'cashapp', 'paypal', 'zelle', 'check', 'other')
    ),
  ADD COLUMN IF NOT EXISTS payment_requested_at TIMESTAMPTZ;

ALTER TABLE public.jobs
  DROP CONSTRAINT IF EXISTS jobs_payment_method_needs_paid_at;
ALTER TABLE public.jobs
  ADD CONSTRAINT jobs_payment_method_needs_paid_at
    CHECK (payment_method IS NULL OR paid_at IS NOT NULL);

-- The dashboard's unpaid list.
CREATE INDEX IF NOT EXISTS jobs_unpaid_idx
  ON public.jobs (user_id, completed_at)
  WHERE status = 'completed' AND paid_at IS NULL AND deleted_at IS NULL;
