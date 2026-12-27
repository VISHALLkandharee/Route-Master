-- ============================================
-- ROUTEMASTER: ONLY VISITS THAT HAPPENED COUNT AS VISITS
-- ============================================
--
-- A past visit that was never marked done used to count as the client's last
-- visit, so a no-show hid them from "Ready to rebook". Now only visits that
-- were started or completed count. The dashboard asks about the others.
-- Same name, inputs and outputs: the live app keeps working after this runs.
--
-- To undo: supabase/rollback/20261228000003_count_only_real_visits_down.sql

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
    SELECT
      j.client_id,
      j.scheduled_date,
      bool_or(j.status IN ('completed', 'in_progress')) AS happened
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
      AND v.happened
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
