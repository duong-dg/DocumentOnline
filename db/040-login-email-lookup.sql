CREATE INDEX employees_login_email_idx ON employees(lower(email))
WHERE deleted_at IS NULL AND email IS NOT NULL;
