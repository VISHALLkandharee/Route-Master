-- ============================================
-- ROUTEMASTER: LAST VISIT AND RHYTHM ON EACH CLIENT
-- ============================================
--
-- A client who comes from a spreadsheet has no visits here yet, so "who's
-- due" had nothing to go on. These two optional columns fill that gap.
-- Both are nullable: the app version already live keeps working after this
-- runs. Run it BEFORE deploying the app version that reads them.
--
-- To undo: supabase/rollback/20261228000002_client_last_visit_down.sql

ALTER TABLE public.clients
  ADD COLUMN last_visit_on DATE,
  ADD COLUMN repeat_weeks INTEGER CHECK (repeat_weeks BETWEEN 1 AND 52);

COMMENT ON COLUMN public.clients.last_visit_on IS
  'Last visit before Routemaster, from the user or an import. A later visit in jobs wins.';
COMMENT ON COLUMN public.clients.repeat_weeks IS
  'How often the client comes back, set by the user. NULL: measured from visits, else the service default.';
