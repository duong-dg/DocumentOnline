ALTER TABLE proposal_templates ADD COLUMN parallel_count smallint NOT NULL DEFAULT 0,
  ADD COLUMN parallel_mode text NOT NULL DEFAULT 'all' CHECK (parallel_mode IN ('all','any')),
  ADD CHECK (parallel_count=0 OR (lock_review_route AND parallel_count BETWEEN 2 AND 8 AND parallel_count<=cardinality(reviewer_ids)));

ALTER TABLE proposals ADD COLUMN parallel_count smallint NOT NULL DEFAULT 0,
  ADD COLUMN parallel_start smallint,
  ADD COLUMN parallel_mode text NOT NULL DEFAULT 'all' CHECK (parallel_mode IN ('all','any')),
  ADD CHECK ((parallel_count=0 AND parallel_start IS NULL) OR
    (review_route_locked AND parallel_count BETWEEN 2 AND 8 AND parallel_start IS NOT NULL AND parallel_start BETWEEN 1 AND 7
      AND parallel_start+parallel_count-1<=8));

ALTER TABLE proposal_reviewers DROP CONSTRAINT proposal_reviewers_pkey,
  ADD PRIMARY KEY (proposal_id,stage,employee_id),
  ADD COLUMN approved_revision integer;
