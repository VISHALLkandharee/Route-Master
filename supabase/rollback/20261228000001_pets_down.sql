-- Undoes 20261228000001_pets.sql. Put the app version from before pets back
-- first, then run this. It permanently deletes every saved pet; clients,
-- visits and repeating jobs are kept.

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

ALTER TABLE public.jobs DROP COLUMN IF EXISTS pet_ids;
ALTER TABLE public.job_series DROP COLUMN IF EXISTS pet_ids;
DROP TABLE IF EXISTS public.pets;
