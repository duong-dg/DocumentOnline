ALTER TABLE folders ADD COLUMN all_active boolean NOT NULL DEFAULT false;
ALTER TABLE documents ADD COLUMN all_active boolean NOT NULL DEFAULT false;

CREATE TABLE folder_department_access (
  folder_id bigint REFERENCES folders(id) ON DELETE RESTRICT,
  department_id bigint REFERENCES departments(id) ON DELETE RESTRICT,
  PRIMARY KEY (folder_id, department_id)
);

CREATE TABLE document_department_access (
  document_id bigint REFERENCES documents(id) ON DELETE CASCADE,
  department_id bigint REFERENCES departments(id) ON DELETE RESTRICT,
  PRIMARY KEY (document_id, department_id)
);

CREATE INDEX folder_department_access_department_idx ON folder_department_access(department_id);
CREATE INDEX document_department_access_department_idx ON document_department_access(department_id);

CREATE OR REPLACE FUNCTION can_view_document(viewer_id bigint, target_id bigint)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM documents d
    JOIN employees e ON e.id = viewer_id AND e.active AND e.deleted_at IS NULL AND NOT e.must_change_password
    LEFT JOIN folders f ON f.id = d.folder_id
    WHERE d.id = target_id AND d.trashed_at IS NULL AND (
      d.all_active OR f.all_active
      OR EXISTS (SELECT 1 FROM document_access a WHERE a.document_id = d.id AND a.employee_id = e.id)
      OR EXISTS (SELECT 1 FROM folder_access a WHERE a.folder_id = d.folder_id AND a.employee_id = e.id)
      OR EXISTS (SELECT 1 FROM document_department_access a WHERE a.document_id = d.id AND a.department_id = e.department_id)
      OR EXISTS (SELECT 1 FROM folder_department_access a WHERE a.folder_id = d.folder_id AND a.department_id = e.department_id)
      OR EXISTS (
        SELECT 1 FROM group_members gm WHERE gm.employee_id = e.id AND (
          EXISTS (SELECT 1 FROM document_group_access a WHERE a.document_id = d.id AND a.group_id = gm.group_id)
          OR EXISTS (SELECT 1 FROM folder_group_access a WHERE a.folder_id = d.folder_id AND a.group_id = gm.group_id)
        )
      )
    )
  );
$$;
