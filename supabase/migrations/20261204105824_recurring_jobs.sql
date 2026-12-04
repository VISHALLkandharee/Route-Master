-- ============================================
-- ROUTEMASTER — RECURRING JOBS
-- ============================================
--
-- Mobile service work repeats: a pool every week, a dog every 6 weeks. A
-- job_series row holds the repeat rule. Its visits are ordinary jobs rows
-- (so routing, arrival texts and supplies work unchanged), generated up to a
-- rolling horizon and topped up daily by the morning cron.
--
-- One visit per series per date is enforced by a unique index that also
-- covers soft-deleted rows, so deleting a single visit skips that date
-- instead of the generator recreating it.

CREATE TABLE public.job_series (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  client_id           UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  title               TEXT NOT NULL,
  interval_weeks      INTEGER NOT NULL CHECK (interval_weeks BETWEEN 1 AND 52),
  start_date          DATE NOT NULL,
  scheduled_time      TIME NOT NULL,
  latest_start_time   TIME,
  estimated_duration  INTEGER NOT NULL DEFAULT 60 CHECK (estimated_duration > 0),
  price               DECIMAL(10, 2),
  notes               TEXT,
  active              BOOLEAN NOT NULL DEFAULT TRUE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT job_series_latest_start_after_earliest
    CHECK (latest_start_time IS NULL OR latest_start_time > scheduled_time)
);

ALTER TABLE public.job_series ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users can view own job series"
ON public.job_series FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "users can insert own job series"
ON public.job_series FOR INSERT
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (
    SELECT 1 FROM public.clients c
    WHERE c.id = client_id AND c.user_id = auth.uid() AND c.deleted_at IS NULL
  )
);

CREATE POLICY "users can update own job series"
ON public.job_series FOR UPDATE
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE ON TABLE public.job_series TO authenticated;
GRANT ALL ON TABLE public.job_series TO service_role;

CREATE INDEX job_series_user_id_idx ON public.job_series(user_id);
CREATE INDEX job_series_active_idx ON public.job_series(active) WHERE active;

CREATE TRIGGER job_series_updated_at
  BEFORE UPDATE ON public.job_series
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

ALTER TABLE public.jobs
  ADD COLUMN series_id UUID REFERENCES public.job_series(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX jobs_series_date_unique
  ON public.jobs(series_id, scheduled_date)
  WHERE series_id IS NOT NULL;

-- ─────────────────────────────────────────────────────────────────
-- Generate a series' visits from its start date through p_until.
-- SECURITY INVOKER: for signed-in users RLS limits this to their own series.
-- ─────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.generate_series_jobs(
  p_series_id UUID,
  p_until DATE
)
RETURNS INTEGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_until DATE := LEAST(p_until, CURRENT_DATE + 182);
  v_inserted INTEGER;
BEGIN
  INSERT INTO public.jobs (
    user_id, client_id, series_id, title, status,
    scheduled_date, scheduled_time, latest_start_time, estimated_duration,
    price, notes, address, latitude, longitude
  )
  SELECT
    s.user_id, s.client_id, s.id, s.title, 'pending',
    visit_date::DATE, s.scheduled_time, s.latest_start_time, s.estimated_duration,
    s.price, s.notes, c.address, c.latitude, c.longitude
  FROM public.job_series AS s
  JOIN public.clients AS c
    ON c.id = s.client_id AND c.user_id = s.user_id AND c.deleted_at IS NULL
  CROSS JOIN LATERAL generate_series(
    s.start_date::TIMESTAMP,
    v_until::TIMESTAMP,
    make_interval(weeks => s.interval_weeks)
  ) AS visit_date
  WHERE s.id = p_series_id
    AND s.active
  ON CONFLICT (series_id, scheduled_date) WHERE series_id IS NOT NULL DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  RETURN v_inserted;
END;
$$;

REVOKE ALL ON FUNCTION public.generate_series_jobs(UUID, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.generate_series_jobs(UUID, DATE) TO authenticated, service_role;

-- Daily top-up for every active series. Service role only (cron).
CREATE OR REPLACE FUNCTION public.extend_active_job_series(p_until DATE)
RETURNS INTEGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_series_id UUID;
  v_total INTEGER := 0;
BEGIN
  FOR v_series_id IN SELECT id FROM public.job_series WHERE active LOOP
    v_total := v_total + public.generate_series_jobs(v_series_id, p_until);
  END LOOP;
  RETURN v_total;
END;
$$;

REVOKE ALL ON FUNCTION public.extend_active_job_series(DATE) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.extend_active_job_series(DATE) TO service_role;

-- ─────────────────────────────────────────────────────────────────
-- Stop a series and remove its not-yet-started visits from p_from onward.
-- Completed, in-progress and cancelled visits stay in history.
-- ─────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.stop_job_series(
  p_series_id UUID,
  p_from DATE
)
RETURNS INTEGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_removed INTEGER;
BEGIN
  UPDATE public.job_series
  SET active = FALSE
  WHERE id = p_series_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Repeating job not found.' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.jobs
  SET deleted_at = NOW()
  WHERE series_id = p_series_id
    AND scheduled_date >= p_from
    AND status = 'pending'
    AND deleted_at IS NULL;

  GET DIAGNOSTICS v_removed = ROW_COUNT;
  RETURN v_removed;
END;
$$;

REVOKE ALL ON FUNCTION public.stop_job_series(UUID, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.stop_job_series(UUID, DATE) TO authenticated, service_role;

-- ─────────────────────────────────────────────────────────────────
-- Keep upcoming visits at the client's current address. Visits on a day
-- whose route is already planned keep their stop so the saved route stays
-- consistent; the user can re-optimize that day.
-- ─────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.sync_client_address_to_upcoming_jobs()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.address IS NOT DISTINCT FROM OLD.address
     AND NEW.latitude IS NOT DISTINCT FROM OLD.latitude
     AND NEW.longitude IS NOT DISTINCT FROM OLD.longitude THEN
    RETURN NEW;
  END IF;

  UPDATE public.jobs AS j
  SET address = NEW.address,
      latitude = NEW.latitude,
      longitude = NEW.longitude
  WHERE j.client_id = NEW.id
    AND j.user_id = NEW.user_id
    AND j.status = 'pending'
    AND j.deleted_at IS NULL
    AND j.scheduled_date >= CURRENT_DATE - 1
    AND NOT EXISTS (
      SELECT 1 FROM public.routes AS r
      WHERE r.user_id = j.user_id
        AND r.scheduled_date = j.scheduled_date
        AND r.deleted_at IS NULL
        AND r.status <> 'pending'
    );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS clients_sync_upcoming_job_addresses ON public.clients;

CREATE TRIGGER clients_sync_upcoming_job_addresses
  AFTER UPDATE OF address, latitude, longitude ON public.clients
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_client_address_to_upcoming_jobs();
