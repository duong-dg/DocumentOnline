ALTER TABLE departments ADD COLUMN work_lead_id bigint REFERENCES employees(id) ON DELETE SET NULL;

ALTER TABLE work_tasks ADD COLUMN parent_task_id bigint REFERENCES work_tasks(id),
  ADD COLUMN batch_size smallint NOT NULL DEFAULT 1 CHECK (batch_size BETWEEN 1 AND 20);
CREATE INDEX work_tasks_parent_idx ON work_tasks(parent_task_id,id) WHERE parent_task_id IS NOT NULL;
