ALTER TABLE proposals
  ADD COLUMN second_reviewer_id bigint REFERENCES employees(id),
  ADD COLUMN review_stage smallint NOT NULL DEFAULT 1,
  ADD COLUMN review_revision integer NOT NULL DEFAULT 0 CHECK (review_revision >= 0),
  ADD CHECK (second_reviewer_id IS NULL OR (second_reviewer_id <> author_id AND second_reviewer_id <> reviewer_id)),
  ADD CHECK (review_stage = 1 OR (review_stage = 2 AND second_reviewer_id IS NOT NULL));

ALTER TABLE proposal_events ADD COLUMN review_stage smallint CHECK (review_stage IN (1,2));
CREATE INDEX proposals_second_reviewer_idx ON proposals(second_reviewer_id,updated_at DESC,id DESC)
  WHERE status='submitted' AND review_stage=2;

CREATE OR REPLACE FUNCTION can_view_proposal(viewer_id bigint, target_id bigint)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM proposals p WHERE p.id=target_id AND
    (p.author_id=viewer_id OR (p.status<>'draft' AND can_review_proposal(viewer_id) AND
      (p.reviewer_id=viewer_id OR (p.second_reviewer_id=viewer_id AND p.review_stage=2)))));
$$;
