ALTER TABLE employees
  ADD COLUMN job_title text CHECK (job_title IS NULL OR char_length(btrim(job_title)) BETWEEN 1 AND 120);
