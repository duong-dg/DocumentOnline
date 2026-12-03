ALTER TABLE documents ADD COLUMN notify_on_access boolean NOT NULL DEFAULT false;
ALTER TABLE notifications ADD COLUMN document_id bigint REFERENCES documents(id) ON DELETE CASCADE;
CREATE UNIQUE INDEX notifications_new_document_recipient ON notifications(document_id,recipient_id) WHERE document_id IS NOT NULL;
