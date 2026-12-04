ALTER TABLE proposal_templates ADD COLUMN review_conditions jsonb NOT NULL DEFAULT '[]'
  CHECK (jsonb_typeof(review_conditions)='array' AND (review_conditions='[]' OR lock_review_route));

ALTER TABLE proposals ADD COLUMN review_conditions jsonb NOT NULL DEFAULT '[]'
  CHECK (jsonb_typeof(review_conditions)='array' AND (review_conditions='[]' OR review_route_locked));
