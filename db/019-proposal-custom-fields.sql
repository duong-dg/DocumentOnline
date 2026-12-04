ALTER TABLE proposal_templates
  ADD COLUMN form_fields jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(form_fields)='array' AND jsonb_array_length(form_fields)<=12),
  ADD COLUMN form_version integer NOT NULL DEFAULT 0 CHECK (form_version>=0);

ALTER TABLE proposals
  ADD COLUMN form_fields jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(form_fields)='array' AND jsonb_array_length(form_fields)<=12),
  ADD COLUMN form_values jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(form_values)='array' AND jsonb_array_length(form_values)=jsonb_array_length(form_fields));

ALTER TABLE proposal_events ADD COLUMN submission_values jsonb CHECK (jsonb_typeof(submission_values)='array');
