-- Keep numeric references so removing an attachment does not erase its audit record.
ALTER TABLE audit_events ADD COLUMN proposal_id bigint,
  ADD COLUMN proposal_attachment_id bigint,
  ADD CHECK (action <> 'proposal_attachment_download' OR
    (proposal_id IS NOT NULL AND proposal_attachment_id IS NOT NULL AND actor_id IS NOT NULL));

CREATE INDEX audit_events_proposal_download_idx ON audit_events(proposal_id,occurred_at DESC,id DESC)
  WHERE action='proposal_attachment_download';
