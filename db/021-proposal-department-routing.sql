ALTER TABLE departments ADD COLUMN proposal_reviewer_id bigint REFERENCES employees(id);

ALTER TABLE proposal_templates
  ADD COLUMN use_department_reviewer boolean NOT NULL DEFAULT false,
  ADD COLUMN lock_review_route boolean NOT NULL DEFAULT false,
  ADD CHECK (NOT use_department_reviewer OR cardinality(reviewer_ids)<=7),
  ADD CHECK (NOT lock_review_route OR use_department_reviewer OR cardinality(reviewer_ids)>0);

ALTER TABLE proposals
  ADD COLUMN department_reviewer_id bigint REFERENCES employees(id),
  ADD COLUMN review_route_locked boolean NOT NULL DEFAULT false,
  ADD CHECK (department_reviewer_id IS NULL OR department_reviewer_id<>author_id);
