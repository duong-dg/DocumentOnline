ALTER TABLE employees ADD COLUMN deleted_at timestamptz;

CREATE TABLE smtp_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  host text NOT NULL,
  port integer NOT NULL CHECK (port IN (465,587)),
  sender text NOT NULL,
  username text NOT NULL,
  password_cipher text NOT NULL
);

CREATE TABLE password_resets (
  employee_id bigint PRIMARY KEY REFERENCES employees(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '20 minutes'
);

ALTER TABLE employees ADD COLUMN avatar bytea;
ALTER TABLE employees ADD COLUMN avatar_media_type text CHECK (avatar_media_type IN ('image/png','image/jpeg','image/webp'));
ALTER TABLE employees ADD CHECK ((avatar IS NULL) = (avatar_media_type IS NULL));
ALTER TABLE employees ADD CHECK (avatar IS NULL OR octet_length(avatar) BETWEEN 1 AND 1048576);
