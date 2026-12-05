CREATE TABLE job_titles (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL UNIQUE CHECK (name=btrim(name) AND char_length(name) BETWEEN 1 AND 120)
);
CREATE UNIQUE INDEX job_titles_name_lower_idx ON job_titles(lower(name));

INSERT INTO job_titles(name)
SELECT DISTINCT ON (lower(btrim(job_title))) btrim(job_title)
FROM employees
WHERE job_title IS NOT NULL
ORDER BY lower(btrim(job_title)),id;

UPDATE employees e SET job_title=t.name FROM job_titles t
WHERE lower(btrim(e.job_title))=lower(t.name) AND e.job_title IS DISTINCT FROM t.name;

ALTER TABLE employees ADD CONSTRAINT employees_job_title_fkey
  FOREIGN KEY(job_title) REFERENCES job_titles(name) ON UPDATE CASCADE;
CREATE INDEX employees_job_title_idx ON employees(job_title) WHERE job_title IS NOT NULL;
