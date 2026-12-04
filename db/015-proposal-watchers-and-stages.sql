CREATE TABLE proposal_reviewers (
  proposal_id bigint NOT NULL REFERENCES proposals(id),
  stage smallint NOT NULL CHECK (stage BETWEEN 1 AND 8),
  employee_id bigint NOT NULL REFERENCES employees(id),
  PRIMARY KEY (proposal_id,stage),
  UNIQUE (proposal_id,employee_id)
);
CREATE INDEX proposal_reviewers_employee_idx ON proposal_reviewers(employee_id,proposal_id);

INSERT INTO proposal_reviewers(proposal_id,stage,employee_id)
  SELECT id,1,reviewer_id FROM proposals
  UNION ALL SELECT id,2,second_reviewer_id FROM proposals WHERE second_reviewer_id IS NOT NULL;

CREATE TABLE proposal_watchers (
  proposal_id bigint NOT NULL REFERENCES proposals(id),
  employee_id bigint NOT NULL REFERENCES employees(id),
  PRIMARY KEY (proposal_id,employee_id)
);
CREATE INDEX proposal_watchers_employee_idx ON proposal_watchers(employee_id,proposal_id);

CREATE OR REPLACE FUNCTION can_view_proposal(viewer_id bigint, target_id bigint)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM proposals p WHERE p.id=target_id AND
    (p.author_id=viewer_id OR (p.status<>'draft' AND (
      EXISTS (SELECT 1 FROM proposal_watchers w WHERE w.proposal_id=p.id AND w.employee_id=viewer_id)
      OR (can_review_proposal(viewer_id) AND EXISTS (SELECT 1 FROM proposal_reviewers r
        WHERE r.proposal_id=p.id AND r.employee_id=viewer_id AND r.stage<=p.review_stage))
    ))));
$$;

ALTER TABLE proposals DROP COLUMN reviewer_id, DROP COLUMN second_reviewer_id,
  ADD CHECK (review_stage BETWEEN 1 AND 8);
ALTER TABLE proposal_events DROP CONSTRAINT proposal_events_review_stage_check,
  ADD CHECK (review_stage BETWEEN 1 AND 8);
