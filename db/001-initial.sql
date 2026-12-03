CREATE TABLE departments (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL UNIQUE CHECK (length(btrim(name)) BETWEEN 1 AND 120)
);

CREATE TABLE employees (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username text NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9][a-z0-9_.-]{2,39}$'),
  display_name text NOT NULL,
  password_hash text NOT NULL,
  department_id bigint REFERENCES departments (id) ON DELETE SET NULL,
  role text NOT NULL CHECK (role IN ('admin', 'uploader', 'employee')),
  active boolean NOT NULL DEFAULT true
);

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  employee_id bigint NOT NULL REFERENCES employees (id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_expiry_idx ON sessions (expires_at);

CREATE TABLE access_groups (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL UNIQUE
);

CREATE TABLE group_members (
  group_id bigint REFERENCES access_groups (id) ON DELETE CASCADE,
  employee_id bigint REFERENCES employees (id) ON DELETE CASCADE,
  PRIMARY KEY (group_id, employee_id)
);

CREATE TABLE folders (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL UNIQUE CHECK (length(btrim(name)) BETWEEN 1 AND 120)
);

CREATE TABLE documents (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  folder_id bigint REFERENCES folders (id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  created_by bigint NOT NULL REFERENCES employees (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  trashed_at timestamptz
);

CREATE TABLE document_versions (
  document_id bigint REFERENCES documents (id) ON DELETE RESTRICT,
  version integer CHECK (version > 0),
  file_name text NOT NULL,
  media_type text NOT NULL,
  file_content bytea NOT NULL CHECK (octet_length(file_content) BETWEEN 1 AND 20971520),
  uploaded_by bigint NOT NULL REFERENCES employees (id),
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (document_id, version)
);

CREATE TABLE document_access (
  document_id bigint REFERENCES documents (id) ON DELETE CASCADE,
  employee_id bigint REFERENCES employees (id) ON DELETE CASCADE,
  PRIMARY KEY (document_id, employee_id)
);

CREATE TABLE document_group_access (
  document_id bigint REFERENCES documents (id) ON DELETE CASCADE,
  group_id bigint REFERENCES access_groups (id) ON DELETE CASCADE,
  PRIMARY KEY (document_id, group_id)
);

CREATE TABLE folder_access (
  folder_id bigint REFERENCES folders (id) ON DELETE CASCADE,
  employee_id bigint REFERENCES employees (id) ON DELETE CASCADE,
  PRIMARY KEY (folder_id, employee_id)
);

CREATE TABLE folder_group_access (
  folder_id bigint REFERENCES folders (id) ON DELETE CASCADE,
  group_id bigint REFERENCES access_groups (id) ON DELETE CASCADE,
  PRIMARY KEY (folder_id, group_id)
);

CREATE TABLE audit_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id bigint REFERENCES employees (id),
  action text NOT NULL,
  document_id bigint REFERENCES documents (id),
  occurred_at timestamptz NOT NULL DEFAULT now()
);

-- Used before exposing metadata or file bytes. Membership, grants and account status
-- are always read from the database at request time.
CREATE FUNCTION can_view_document(viewer_id bigint, target_id bigint)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM documents d
    JOIN employees e ON e.id = viewer_id AND e.active
    WHERE d.id = target_id AND d.trashed_at IS NULL AND (
      EXISTS (SELECT 1 FROM document_access a WHERE a.document_id = d.id AND a.employee_id = e.id)
      OR EXISTS (SELECT 1 FROM folder_access a WHERE a.folder_id = d.folder_id AND a.employee_id = e.id)
      OR EXISTS (
        SELECT 1 FROM group_members gm WHERE gm.employee_id = e.id AND (
          EXISTS (SELECT 1 FROM document_group_access a WHERE a.document_id = d.id AND a.group_id = gm.group_id)
          OR EXISTS (SELECT 1 FROM folder_group_access a WHERE a.folder_id = d.folder_id AND a.group_id = gm.group_id)
        )
      )
    )
  );
$$;

CREATE TABLE login_attempts (
  username text PRIMARY KEY,
  attempts integer NOT NULL,
  resets_at timestamptz NOT NULL
);

CREATE INDEX documents_folder_idx ON documents (folder_id);
CREATE INDEX audit_events_recent_idx ON audit_events (occurred_at DESC);
