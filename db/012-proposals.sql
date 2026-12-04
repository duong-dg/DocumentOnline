ALTER TABLE employees ADD COLUMN can_review_proposals boolean NOT NULL DEFAULT false;

CREATE TABLE proposals (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  author_id bigint NOT NULL REFERENCES employees(id),
  reviewer_id bigint NOT NULL REFERENCES employees(id),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 12000),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','submitted','approved','returned')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (author_id <> reviewer_id)
);
CREATE INDEX proposals_author_idx ON proposals(author_id,updated_at DESC,id DESC);
CREATE INDEX proposals_reviewer_idx ON proposals(reviewer_id,updated_at DESC,id DESC) WHERE status <> 'draft';

CREATE TABLE proposal_attachments (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  proposal_id bigint NOT NULL REFERENCES proposals(id),
  file_name text NOT NULL,
  media_type text NOT NULL,
  file_content bytea NOT NULL CHECK (octet_length(file_content) BETWEEN 1 AND 20971520)
);
CREATE INDEX proposal_attachments_proposal_idx ON proposal_attachments(proposal_id,id);

CREATE TABLE proposal_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  proposal_id bigint NOT NULL REFERENCES proposals(id),
  actor_id bigint NOT NULL REFERENCES employees(id),
  event text NOT NULL CHECK (event IN ('created','submitted','approved','returned','withdrawn')),
  note text,
  submission_title text,
  submission_body text,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX proposal_events_proposal_idx ON proposal_events(proposal_id,id);

ALTER TABLE notifications ADD COLUMN proposal_id bigint REFERENCES proposals(id);

CREATE FUNCTION can_review_proposal(viewer_id bigint)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM employees e WHERE e.id=viewer_id AND e.active
    AND e.deleted_at IS NULL AND NOT e.must_change_password AND (e.role='admin' OR e.can_review_proposals));
$$;

CREATE FUNCTION can_view_proposal(viewer_id bigint, target_id bigint)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM proposals p WHERE p.id=target_id AND
    (p.author_id=viewer_id OR (p.reviewer_id=viewer_id AND p.status<>'draft' AND can_review_proposal(viewer_id))));
$$;
