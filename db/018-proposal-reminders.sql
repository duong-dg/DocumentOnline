ALTER TABLE proposals
  ADD COLUMN review_reminded_at timestamptz,
  ADD COLUMN overdue_reminded boolean NOT NULL DEFAULT false;

ALTER TABLE proposal_events DROP CONSTRAINT proposal_events_event_check,
  ALTER COLUMN actor_id DROP NOT NULL,
  ADD CONSTRAINT proposal_events_event_check
    CHECK (event IN ('created','submitted','approved','returned','withdrawn','delegated','reminded','overdue_reminded')),
  ADD CHECK ((event='overdue_reminded')=(actor_id IS NULL));
