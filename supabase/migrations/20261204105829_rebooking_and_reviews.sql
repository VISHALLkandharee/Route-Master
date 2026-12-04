-- ============================================
-- ROUTEMASTER — REBOOKING SUGGESTIONS AND REVIEW REQUESTS
-- ============================================

-- One row per active client: their last past visit, next booked visit, and
-- typical gap between visits. The app uses this to find clients who are due
-- again and have nothing booked. Summarised in SQL so it is not capped by the
-- API's row limit on jobs.
CREATE OR REPLACE FUNCTION public.client_visit_stats(p_today DATE)
RETURNS TABLE (
  client_id UUID,
  last_visit DATE,
  next_visit DATE,
  past_visits INTEGER,
  typical_gap_days INTEGER
)
LANGUAGE sql
STABLE
SET search_path = pg_catalog, public
AS $$
  WITH visits AS (
    SELECT j.client_id, j.scheduled_date
    FROM public.jobs AS j
    WHERE j.user_id = auth.uid()
      AND j.deleted_at IS NULL
      AND j.status <> 'cancelled'
    GROUP BY j.client_id, j.scheduled_date
  ),
  past AS (
    SELECT
      v.client_id,
      v.scheduled_date,
      v.scheduled_date - lag(v.scheduled_date) OVER (
        PARTITION BY v.client_id ORDER BY v.scheduled_date
      ) AS gap
    FROM visits AS v
    WHERE v.scheduled_date < p_today
  ),
  past_summary AS (
    SELECT
      p.client_id,
      max(p.scheduled_date) AS last_visit,
      count(*)::INTEGER AS past_visits,
      round(percentile_cont(0.5) WITHIN GROUP (ORDER BY p.gap))::INTEGER AS typical_gap_days
    FROM past AS p
    GROUP BY p.client_id
  ),
  upcoming AS (
    SELECT v.client_id, min(v.scheduled_date) AS next_visit
    FROM visits AS v
    WHERE v.scheduled_date >= p_today
    GROUP BY v.client_id
  )
  SELECT
    c.id,
    ps.last_visit,
    u.next_visit,
    COALESCE(ps.past_visits, 0),
    ps.typical_gap_days
  FROM public.clients AS c
  LEFT JOIN past_summary AS ps ON ps.client_id = c.id
  LEFT JOIN upcoming AS u ON u.client_id = c.id
  WHERE c.user_id = auth.uid()
    AND c.deleted_at IS NULL;
$$;

REVOKE ALL ON FUNCTION public.client_visit_stats(DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.client_visit_stats(DATE) TO authenticated;

-- Link sent to clients after a completed visit (e.g. a Google review link).
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS review_url TEXT
    CHECK (review_url IS NULL OR (review_url ~* '^https://' AND length(review_url) <= 500));
