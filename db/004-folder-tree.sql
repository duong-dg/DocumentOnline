ALTER TABLE folders ADD COLUMN parent_id bigint REFERENCES folders(id) ON DELETE RESTRICT;
ALTER TABLE folders DROP CONSTRAINT folders_name_key;
ALTER TABLE folders ADD UNIQUE NULLS NOT DISTINCT (parent_id,name);
CREATE INDEX folders_parent_idx ON folders(parent_id);
