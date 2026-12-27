-- Undoes 20261228000002_client_last_visit.sql. Put the earlier app version
-- back first. It permanently deletes the saved last-visit dates and rhythms;
-- clients and visits are kept.

ALTER TABLE public.clients
  DROP COLUMN IF EXISTS last_visit_on,
  DROP COLUMN IF EXISTS repeat_weeks;
