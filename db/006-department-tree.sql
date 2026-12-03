ALTER TABLE departments ADD COLUMN parent_id bigint REFERENCES departments(id) ON DELETE RESTRICT;
ALTER TABLE departments DROP CONSTRAINT departments_name_key;
ALTER TABLE departments ADD UNIQUE NULLS NOT DISTINCT (parent_id,name);
CREATE INDEX departments_parent_idx ON departments(parent_id);
CREATE INDEX employees_department_idx ON employees(department_id);
