ALTER TABLE folders ADD COLUMN inherit_parent_permissions boolean NOT NULL DEFAULT false;
ALTER TABLE folders ADD CHECK (parent_id IS NOT NULL OR NOT inherit_parent_permissions);

CREATE FUNCTION folder_permission_sources(target_id bigint)
RETURNS SETOF bigint LANGUAGE sql STABLE STRICT AS $$
  WITH RECURSIVE sources(id, parent_id, inherit_parent_permissions) AS (
    SELECT f.id, f.parent_id, f.inherit_parent_permissions FROM folders f WHERE f.id=target_id
    UNION
    SELECT f.id, f.parent_id, f.inherit_parent_permissions FROM folders f JOIN sources s
      ON f.id=s.parent_id AND s.inherit_parent_permissions
  )
  SELECT id FROM sources;
$$;

CREATE FUNCTION can_use_folder(viewer_id bigint, target_id bigint)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM employees e
    JOIN folders f ON f.id IN (SELECT folder_permission_sources(target_id))
    WHERE e.id=viewer_id AND e.active AND e.deleted_at IS NULL AND NOT e.must_change_password AND (
      f.all_active
      OR EXISTS (SELECT 1 FROM folder_access a WHERE a.folder_id=f.id AND a.employee_id=e.id)
      OR EXISTS (SELECT 1 FROM folder_department_access a WHERE a.folder_id=f.id AND a.department_id IN (SELECT viewer_department_ids(viewer_id)))
      OR EXISTS (SELECT 1 FROM folder_group_access a JOIN group_members gm USING(group_id) WHERE a.folder_id=f.id AND gm.employee_id=e.id)
    )
  );
$$;

CREATE OR REPLACE FUNCTION can_view_document(viewer_id bigint, target_id bigint)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM documents d
    JOIN employees e ON e.id = viewer_id AND e.active AND e.deleted_at IS NULL AND NOT e.must_change_password
    WHERE d.id = target_id AND d.trashed_at IS NULL AND (
      d.all_active OR can_use_folder(viewer_id, d.folder_id)
      OR EXISTS (SELECT 1 FROM document_access a WHERE a.document_id = d.id AND a.employee_id = e.id)
      OR EXISTS (SELECT 1 FROM document_department_access a WHERE a.document_id = d.id AND a.department_id IN (SELECT viewer_department_ids(viewer_id)))
      OR EXISTS (SELECT 1 FROM document_group_access a JOIN group_members gm USING(group_id)
        WHERE a.document_id=d.id AND gm.employee_id=e.id)
    )
  );
$$;
