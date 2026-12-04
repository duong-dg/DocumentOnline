ALTER TABLE proposal_attachments ADD COLUMN removed_at timestamptz;

CREATE TABLE proposal_submission_attachments (
  submission_id bigint NOT NULL REFERENCES proposal_events(id),
  attachment_id bigint NOT NULL REFERENCES proposal_attachments(id),
  PRIMARY KEY (submission_id,attachment_id)
);

CREATE INDEX proposal_submission_attachments_file_idx ON proposal_submission_attachments(attachment_id);
