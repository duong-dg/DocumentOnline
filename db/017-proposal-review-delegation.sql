ALTER TABLE proposal_events DROP CONSTRAINT proposal_events_event_check,
  ADD CONSTRAINT proposal_events_event_check CHECK (event IN ('created','submitted','approved','returned','withdrawn','delegated')),
  ADD COLUMN delegate_id bigint REFERENCES employees(id),
  ADD CHECK ((event='delegated')=(delegate_id IS NOT NULL));
