ALTER TABLE employees ADD COLUMN email text;
ALTER TABLE employees ADD COLUMN must_change_password boolean NOT NULL DEFAULT false;
ALTER TABLE audit_events ADD COLUMN client_ip inet;

CREATE TABLE branding_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  logo bytea,
  media_type text CHECK (media_type IN ('image/png','image/jpeg','image/webp')),
  CHECK ((logo IS NULL) = (media_type IS NULL)),
  CHECK (logo IS NULL OR octet_length(logo) BETWEEN 1 AND 1048576)
);

CREATE TABLE employee_imports (
  token text PRIMARY KEY,
  admin_id bigint NOT NULL REFERENCES employees(id),
  rows jsonb NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '30 minutes'
);
ALTER TABLE employee_imports ADD COLUMN completed boolean NOT NULL DEFAULT false;
