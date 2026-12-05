ALTER TABLE employees ADD COLUMN allow_tasks boolean NOT NULL DEFAULT false,
  ADD COLUMN can_assign_tasks boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION employee_module_access(employee_id bigint, module_name text)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM employees e WHERE e.id=employee_id AND e.active
    AND e.deleted_at IS NULL AND NOT e.must_change_password
    AND CASE module_name WHEN 'documents' THEN e.role='admin' OR e.allow_documents
      WHEN 'proposals' THEN e.role='admin' OR e.allow_proposals
      WHEN 'tasks' THEN e.role='admin' OR e.allow_tasks ELSE false END);
$$;

CREATE TABLE work_tasks (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  creator_id bigint NOT NULL REFERENCES employees(id),
  assignee_id bigint NOT NULL REFERENCES employees(id),
  proposal_id bigint REFERENCES proposals(id),
  request_key uuid NOT NULL,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 180),
  description text NOT NULL CHECK (char_length(description)<=6000),
  due_on date NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','in_progress','completed')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (creator_id,request_key)
);
CREATE INDEX work_tasks_creator_idx ON work_tasks(creator_id,id DESC);
CREATE INDEX work_tasks_assignee_idx ON work_tasks(assignee_id,id DESC);
CREATE TABLE work_task_events (
  task_id bigint NOT NULL REFERENCES work_tasks(id),
  actor_id bigint NOT NULL REFERENCES employees(id),
  status text NOT NULL CHECK (status IN ('pending','in_progress','completed')),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(task_id,status)
);

CREATE FUNCTION can_view_work_task(viewer_id bigint,target_id bigint)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT employee_module_access(viewer_id,'tasks') AND EXISTS (
    SELECT 1 FROM work_tasks t WHERE t.id=target_id AND viewer_id IN (t.creator_id,t.assignee_id)
  );
$$;
ALTER TABLE notifications ADD COLUMN work_task_id bigint REFERENCES work_tasks(id);
