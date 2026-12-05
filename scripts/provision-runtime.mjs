import { database, transaction } from "../lib/db.mjs";

const password = process.env.APP_DB_PASSWORD;
if (!password || password.length < 24 || password.length > 128) throw new Error("APP_DB_PASSWORD phải dài 24–128 ký tự.");
try {
  await transaction(async client => {
    await client.query("SELECT pg_advisory_xact_lock(78110427)");
    await client.query(`DO $$ BEGIN
      IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='document_runtime') THEN
        CREATE ROLE document_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
      END IF;
    END $$`);
    const { rows: [command] } = await client.query("SELECT format('ALTER ROLE document_runtime PASSWORD %L', $1::text) AS sql", [password]);
    await client.query(command.sql);
    await client.query(`
      GRANT USAGE ON SCHEMA public TO document_runtime;
      GRANT SELECT ON schema_migrations TO document_runtime;
      GRANT SELECT ON employees, sessions, departments, folders, documents, document_versions,
        document_access, document_group_access, folder_access, folder_group_access, group_members,
        access_groups, login_attempts, audit_events, branding_settings, employee_imports TO document_runtime;
      GRANT INSERT ON employees, sessions, departments, folders, documents, document_versions,
        document_access, document_group_access, folder_access, folder_group_access, group_members,
        access_groups, login_attempts, audit_events, branding_settings, employee_imports TO document_runtime;
      GRANT UPDATE (department_id, active, password_hash, email) ON employees TO document_runtime;
      GRANT UPDATE (must_change_password, display_name, deleted_at, avatar, avatar_media_type) ON employees TO document_runtime;
      GRANT UPDATE (can_edit_profile, role, job_title) ON employees TO document_runtime;
      GRANT SELECT, INSERT, DELETE ON job_titles TO document_runtime;
      GRANT UPDATE (name) ON job_titles TO document_runtime;
      GRANT UPDATE (can_review_proposals) ON employees TO document_runtime;
      GRANT UPDATE (can_cancel_after_approval) ON employees TO document_runtime;
      GRANT UPDATE (allow_documents,allow_proposals) ON employees TO document_runtime;
      GRANT UPDATE (allow_tasks,can_assign_tasks) ON employees TO document_runtime;
      GRANT SELECT, INSERT ON work_tasks, work_task_events, work_task_updates TO document_runtime;
      GRANT SELECT, INSERT, DELETE ON work_task_collaborators TO document_runtime;
      GRANT UPDATE (status,updated_at,due_on,assignee_id,revision,department_id,allow_delegation) ON work_tasks TO document_runtime;
      GRANT SELECT, INSERT ON proposals, proposal_attachments, proposal_events TO document_runtime;
      GRANT SELECT, INSERT ON proposal_comments TO document_runtime;
      GRANT SELECT, INSERT ON proposal_submission_attachments TO document_runtime;
      GRANT UPDATE (title, body, status, updated_at, review_stage, review_revision, review_due_at) ON proposals TO document_runtime;
      GRANT UPDATE (review_reminded_at, overdue_reminded) ON proposals TO document_runtime;
      GRANT UPDATE (form_values) ON proposals TO document_runtime;
      GRANT UPDATE (priority) ON proposals TO document_runtime;
      GRANT UPDATE (cancelled_from) ON proposals TO document_runtime;
      GRANT UPDATE (review_conditions,department_reviewer_id) ON proposals TO document_runtime;
      GRANT SELECT, INSERT, DELETE ON proposal_reviewers, proposal_watchers TO document_runtime;
      GRANT UPDATE (employee_id) ON proposal_reviewers TO document_runtime;
      GRANT UPDATE (approved_revision) ON proposal_reviewers TO document_runtime;
      GRANT DELETE ON proposal_attachments TO document_runtime;
      GRANT UPDATE (removed_at) ON proposal_attachments TO document_runtime;
      GRANT SELECT, INSERT ON proposal_templates TO document_runtime;
      GRANT UPDATE (name,title,body,active,reviewer_ids,watcher_ids,review_hours) ON proposal_templates TO document_runtime;
      GRANT UPDATE (form_fields,form_version) ON proposal_templates TO document_runtime;
      GRANT UPDATE (use_department_reviewer,lock_review_route) ON proposal_templates TO document_runtime;
      GRANT UPDATE (review_conditions) ON proposal_templates TO document_runtime;
      GRANT UPDATE (parallel_count,parallel_mode) ON proposal_templates TO document_runtime;
      GRANT UPDATE ON branding_settings, employee_imports TO document_runtime;
      GRANT UPDATE (name) ON folders TO document_runtime;
      GRANT UPDATE (name, parent_id) ON departments TO document_runtime;
      GRANT UPDATE (proposal_reviewer_id) ON departments TO document_runtime;
      GRANT UPDATE (work_lead_id) ON departments TO document_runtime;
      GRANT UPDATE (trashed_at) ON documents TO document_runtime;
      GRANT UPDATE (folder_id) ON documents TO document_runtime;
      GRANT UPDATE (all_active) ON documents, folders TO document_runtime;
      GRANT UPDATE (inherit_parent_permissions) ON folders TO document_runtime;
      GRANT SELECT, INSERT, DELETE ON document_department_access, folder_department_access TO document_runtime;
      GRANT SELECT, INSERT ON notifications TO document_runtime;
      GRANT SELECT, INSERT, UPDATE ON smtp_settings TO document_runtime;
      GRANT SELECT, INSERT, UPDATE, DELETE ON password_resets TO document_runtime;
      GRANT UPDATE (read_at) ON notifications TO document_runtime;
      GRANT UPDATE (id) ON folders, documents, access_groups TO document_runtime;
      GRANT UPDATE ON login_attempts TO document_runtime;
      GRANT DELETE ON sessions, login_attempts, document_access, document_group_access,
        folder_access, folder_group_access, group_members, employee_imports, folders, departments, access_groups TO document_runtime;
      GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO document_runtime;
      GRANT EXECUTE ON FUNCTION can_view_document(bigint,bigint) TO document_runtime;
      GRANT EXECUTE ON FUNCTION viewer_department_ids(bigint) TO document_runtime;
      GRANT EXECUTE ON FUNCTION can_use_folder(bigint,bigint), folder_permission_sources(bigint) TO document_runtime;
    `);
  });
} finally {
  await database().end();
}
