ALTER TABLE proposals ADD COLUMN priority text NOT NULL DEFAULT 'normal'
  CHECK (priority IN ('normal','high','urgent'));

ALTER TABLE proposal_events ADD COLUMN submission_priority text
  CHECK (submission_priority IN ('normal','high','urgent') AND event='submitted' OR submission_priority IS NULL);
