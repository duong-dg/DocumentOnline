ALTER TABLE proposals DROP CONSTRAINT proposals_status_check,
  ADD CONSTRAINT proposals_status_check CHECK (status IN ('draft','submitted','approved','returned','rejected'));

ALTER TABLE proposal_events DROP CONSTRAINT proposal_events_event_check,
  ADD CONSTRAINT proposal_events_event_check
    CHECK (event IN ('created','submitted','approved','returned','rejected','withdrawn','delegated','reminded','overdue_reminded')),
  ADD CHECK (event<>'rejected' OR (review_stage IS NOT NULL AND note IS NOT NULL AND btrim(note)<>''));
