CREATE FUNCTION viewer_department_ids(viewer_id bigint)
RETURNS SETOF bigint LANGUAGE sql STABLE AS $$
  WITH RECURSIVE ancestors(id,parent_id) AS (
    SELECT d.id,d.parent_id FROM employees e
    JOIN departments d ON d.id=e.department_id
    WHERE e.id=viewer_id AND e.active AND e.deleted_at IS NULL AND NOT e.must_change_password
    UNION
    SELECT d.id,d.parent_id FROM departments d JOIN ancestors a ON a.parent_id=d.id
  )
  SELECT id FROM ancestors;
$$;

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
      OR EXISTS (SELECT 1 FROM document_department_access a WHERE a.document_id = d.id AND a.department_id IN (SELECT viewer_department_ids(viewer_id)))
      OR EXISTS (SELECT 1 FROM folder_department_access a WHERE a.folder_id = d.folder_id AND a.department_id IN (SELECT viewer_department_ids(viewer_id)))
      OR EXISTS (
        SELECT 1 FROM group_members gm WHERE gm.employee_id = e.id AND (
          EXISTS (SELECT 1 FROM document_group_access a WHERE a.document_id = d.id AND a.group_id = gm.group_id)
          OR EXISTS (SELECT 1 FROM folder_group_access a WHERE a.folder_id = d.folder_id AND a.group_id = gm.group_id)
        )
      )
    )
  );
$$;
