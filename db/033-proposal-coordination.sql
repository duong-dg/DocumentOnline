ALTER TABLE proposal_events DROP CONSTRAINT proposal_events_event_check,
  DROP CONSTRAINT proposal_events_check,
  ADD COLUMN previous_reviewer_id bigint REFERENCES employees(id),
  ADD CHECK ((event IN ('delegated','reassigned'))=(delegate_id IS NOT NULL)),
  ADD CHECK ((event='reassigned')=(previous_reviewer_id IS NOT NULL)),
  ADD CONSTRAINT proposal_events_event_check
    CHECK (event IN ('created','submitted','approved','returned','rejected','cancelled','withdrawn','delegated','reassigned','reminded','overdue_reminded'));
