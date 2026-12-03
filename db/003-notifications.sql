CREATE TABLE notifications (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  recipient_id bigint NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  sender_id bigint NOT NULL REFERENCES employees(id),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 160),
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz
);
CREATE INDEX notifications_inbox_idx ON notifications(recipient_id, id DESC);
CREATE INDEX notifications_unread_idx ON notifications(recipient_id) WHERE read_at IS NULL;

ALTER TABLE employees DROP CONSTRAINT employees_department_id_fkey;
ALTER TABLE employees ADD FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT;
ALTER TABLE folder_access DROP CONSTRAINT folder_access_folder_id_fkey;
ALTER TABLE folder_access ADD FOREIGN KEY (folder_id) REFERENCES folders(id) ON DELETE RESTRICT;
ALTER TABLE folder_group_access DROP CONSTRAINT folder_group_access_folder_id_fkey;
ALTER TABLE folder_group_access ADD FOREIGN KEY (folder_id) REFERENCES folders(id) ON DELETE RESTRICT;
ALTER TABLE folder_group_access DROP CONSTRAINT folder_group_access_group_id_fkey;
ALTER TABLE folder_group_access ADD FOREIGN KEY (group_id) REFERENCES access_groups(id) ON DELETE RESTRICT;
ALTER TABLE document_group_access DROP CONSTRAINT document_group_access_group_id_fkey;
ALTER TABLE document_group_access ADD FOREIGN KEY (group_id) REFERENCES access_groups(id) ON DELETE RESTRICT;
ALTER TABLE group_members DROP CONSTRAINT group_members_group_id_fkey;
ALTER TABLE group_members ADD FOREIGN KEY (group_id) REFERENCES access_groups(id) ON DELETE RESTRICT;
