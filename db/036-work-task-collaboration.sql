ALTER TABLE work_tasks ADD COLUMN revision integer NOT NULL DEFAULT 0 CHECK (revision>=0);
ALTER TABLE work_task_events ADD COLUMN note text CHECK (note IS NULL OR (
  status='completed' AND char_length(btrim(note)) BETWEEN 1 AND 3000
));

CREATE TABLE work_task_updates (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  task_id bigint NOT NULL REFERENCES work_tasks(id),
  actor_id bigint NOT NULL REFERENCES employees(id),
  kind text NOT NULL CHECK (kind IN ('comment','deadline','assignee')),
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 3000),
  request_key uuid,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((kind='comment')=(request_key IS NOT NULL)),
  UNIQUE (task_id,actor_id,request_key)
);
CREATE INDEX work_task_updates_thread_idx ON work_task_updates(task_id,kind,id DESC);
