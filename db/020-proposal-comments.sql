CREATE TABLE proposal_comments (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  proposal_id bigint NOT NULL REFERENCES proposals(id),
  author_id bigint NOT NULL REFERENCES employees(id),
  request_id uuid NOT NULL,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (proposal_id,author_id,request_id)
);
CREATE INDEX proposal_comments_order_idx ON proposal_comments(proposal_id,id DESC);
