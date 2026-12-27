-- When a client was reminded of a visit, so nobody is reminded twice.
-- Texts are marked by the groomer's tap, emails by the daily reminder run.
ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS reminder_texted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reminder_emailed_at TIMESTAMPTZ;

-- A moved visit needs a new reminder: the old one named the wrong time.
CREATE OR REPLACE FUNCTION public.clear_visit_reminders()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  NEW.reminder_texted_at := NULL;
  NEW.reminder_emailed_at := NULL;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.clear_visit_reminders() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS clear_visit_reminders_on_move ON public.jobs;
CREATE TRIGGER clear_visit_reminders_on_move
  BEFORE UPDATE OF scheduled_date, scheduled_time, latest_start_time ON public.jobs
  FOR EACH ROW
  WHEN (
    OLD.scheduled_date IS DISTINCT FROM NEW.scheduled_date
    OR OLD.scheduled_time IS DISTINCT FROM NEW.scheduled_time
    OR OLD.latest_start_time IS DISTINCT FROM NEW.latest_start_time
  )
  EXECUTE FUNCTION public.clear_visit_reminders();
