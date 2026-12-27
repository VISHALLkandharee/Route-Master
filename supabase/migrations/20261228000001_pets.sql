-- ============================================
-- ROUTEMASTER: PETS UNDER EACH CLIENT
-- ============================================
--
-- Adds a table and two nullable columns, so the version of the app that is
-- already live keeps working after this runs. Run this BEFORE deploying the
-- app version that reads pets.
--
-- To undo: supabase/rollback/20261228000001_pets_down.sql

CREATE TABLE public.pets (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  client_id          UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  name               TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 60),
  breed              TEXT CHECK (length(breed) <= 80),
  size               TEXT CHECK (size IN ('small', 'medium', 'large', 'extra_large')),
  may_bite           BOOLEAN NOT NULL DEFAULT FALSE,
  care_notes         TEXT CHECK (length(care_notes) <= 1000),
  rabies_expires_on  DATE,
  deleted_at         TIMESTAMPTZ DEFAULT NULL,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.pets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users can view own pets"
ON public.pets FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "users can insert own pets"
ON public.pets FOR INSERT
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (
    SELECT 1 FROM public.clients c
    WHERE c.id = client_id AND c.user_id = auth.uid()
  )
);

CREATE POLICY "users can update own pets"
ON public.pets FOR UPDATE
USING (auth.uid() = user_id)
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (
    SELECT 1 FROM public.clients c
    WHERE c.id = client_id AND c.user_id = auth.uid()
  )
);

-- Pets are soft-deleted, so past visits can still name them.
REVOKE ALL ON TABLE public.pets FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.pets TO authenticated;
GRANT ALL ON TABLE public.pets TO service_role;

CREATE INDEX pets_client_id_idx ON public.pets(client_id);
CREATE INDEX pets_user_id_idx ON public.pets(user_id);

CREATE TRIGGER pets_updated_at
  BEFORE UPDATE ON public.pets
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at();

-- Which of the client's pets a visit is for. NULL means all of them, which
-- is also right for every visit booked before pets existed.
ALTER TABLE public.jobs ADD COLUMN pet_ids UUID[];
ALTER TABLE public.job_series ADD COLUMN pet_ids UUID[];

-- Same as before, and also copies the series' pets onto each new visit.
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
    price, notes, address, latitude, longitude, pet_ids
  )
  SELECT
    s.user_id, s.client_id, s.id, s.title, 'pending',
    visit_date::DATE, s.scheduled_time, s.latest_start_time, s.estimated_duration,
    s.price, s.notes, c.address, c.latitude, c.longitude, s.pet_ids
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
