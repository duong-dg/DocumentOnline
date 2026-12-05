ALTER TABLE work_tasks
  ADD COLUMN department_id bigint REFERENCES departments(id) ON DELETE SET NULL,
  ADD COLUMN allow_delegation boolean NOT NULL DEFAULT false;

CREATE TABLE work_task_collaborators (
  task_id bigint NOT NULL REFERENCES work_tasks(id),
  employee_id bigint NOT NULL REFERENCES employees(id),
  PRIMARY KEY(task_id,employee_id)
);
CREATE INDEX work_task_collaborators_employee_idx ON work_task_collaborators(employee_id,task_id);

ALTER TABLE work_task_updates DROP CONSTRAINT work_task_updates_kind_check,
  DROP CONSTRAINT work_task_updates_body_check,
  ADD CHECK (kind IN ('comment','deadline','assignee','department','collaborators','delegation')),
  ADD CHECK (char_length(btrim(body)) BETWEEN 1 AND CASE WHEN kind='collaborators' THEN 6000 ELSE 3000 END);

CREATE OR REPLACE FUNCTION can_view_work_task(viewer_id bigint,target_id bigint)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT employee_module_access(viewer_id,'tasks') AND EXISTS (
    SELECT 1 FROM work_tasks t WHERE t.id=target_id AND (
      viewer_id IN (t.creator_id,t.assignee_id)
      OR EXISTS (SELECT 1 FROM work_task_collaborators c WHERE c.task_id=t.id AND c.employee_id=viewer_id)
    )
  );
$$;
