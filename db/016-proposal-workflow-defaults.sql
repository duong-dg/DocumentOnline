ALTER TABLE proposal_templates
  ADD COLUMN reviewer_ids bigint[] NOT NULL DEFAULT '{}' CHECK (cardinality(reviewer_ids) <= 8),
  ADD COLUMN watcher_ids bigint[] NOT NULL DEFAULT '{}' CHECK (cardinality(watcher_ids) <= 30),
  ADD COLUMN review_hours smallint CHECK (review_hours BETWEEN 1 AND 720);

ALTER TABLE proposals
  ADD COLUMN review_hours smallint CHECK (review_hours BETWEEN 1 AND 720),
  ADD COLUMN review_due_at timestamptz;

CREATE INDEX proposals_pending_due_idx ON proposals(review_due_at, id) WHERE status='submitted' AND review_due_at IS NOT NULL;
