CREATE TABLE proposal_templates (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  title text NOT NULL DEFAULT '' CHECK (char_length(title) <= 200),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 12000),
  active boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX proposal_templates_name_idx ON proposal_templates(lower(name));

ALTER TABLE proposals ADD COLUMN template_id bigint REFERENCES proposal_templates(id),
  ADD COLUMN template_name text,
  ADD CHECK ((template_id IS NULL) = (template_name IS NULL));
