ALTER TABLE employees ADD COLUMN allow_documents boolean NOT NULL DEFAULT true,
  ADD COLUMN allow_proposals boolean NOT NULL DEFAULT true;

CREATE FUNCTION employee_module_access(employee_id bigint, module_name text)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM employees e WHERE e.id=employee_id AND e.active
    AND e.deleted_at IS NULL AND NOT e.must_change_password
    AND CASE module_name WHEN 'documents' THEN e.role='admin' OR e.allow_documents
      WHEN 'proposals' THEN e.role='admin' OR e.allow_proposals ELSE false END);
$$;

ALTER FUNCTION can_view_document(bigint,bigint) RENAME TO can_view_document_grants;
CREATE FUNCTION can_view_document(viewer_id bigint,target_id bigint)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT employee_module_access(viewer_id,'documents') AND can_view_document_grants(viewer_id,target_id);
$$;

ALTER FUNCTION can_view_proposal(bigint,bigint) RENAME TO can_view_proposal_grants;
CREATE FUNCTION can_view_proposal(viewer_id bigint,target_id bigint)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT employee_module_access(viewer_id,'proposals') AND can_view_proposal_grants(viewer_id,target_id);
$$;

CREATE OR REPLACE FUNCTION can_review_proposal(viewer_id bigint)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT employee_module_access(viewer_id,'proposals') AND
    EXISTS (SELECT 1 FROM employees e WHERE e.id=viewer_id AND (e.role='admin' OR e.can_review_proposals));
$$;
