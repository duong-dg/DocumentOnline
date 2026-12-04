#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "${BASH_SOURCE[0]}")/.."

case "${1:-}" in
  backup)
    destination=${2:?Usage: database-backup.sh backup DIRECTORY}
    mkdir -p -- "$destination"
    backup=$(mktemp -- "$destination/document-online-$(date -u +%Y%m%dT%H%M%SZ)-XXXXXX.dump")
    if docker compose exec -T db pg_dump --format=custom --no-owner --no-privileges -U document_online document_online > "$backup"; then
      printf '%s\n' "$backup"
    else
      rm -f -- "$backup"
      exit 1
    fi
    ;;
  verify)
    archive=${2:?Usage: database-backup.sh verify FILE}
    test -s "$archive"
    name="document_verify_$(date -u +%s)_$$_${RANDOM}"
    docker compose exec -T db createdb -U document_online "$name"
    trap 'docker compose exec -T db dropdb -U document_online "$name"' EXIT
    docker compose exec -T db pg_restore --exit-on-error --no-owner --no-privileges -U document_online -d "$name" < "$archive"
    docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U document_online -d "$name" -c '
      SELECT
        (SELECT count(*) FROM employees) AS accounts,
        (SELECT count(*) FROM documents) AS documents,
        (SELECT count(*) FROM document_versions) AS versions,
        (SELECT COALESCE(sum(octet_length(file_content)),0) FROM document_versions) AS file_bytes,
        (SELECT count(*) FROM document_access) AS direct_grants,
        (SELECT count(*) FROM folder_group_access) AS folder_group_grants;
      SELECT
        (SELECT count(*) FROM proposals) AS proposals,
        (SELECT count(*) FROM proposal_events WHERE event = $$submitted$$) AS proposal_submissions,
        (SELECT count(*) FROM proposal_comments) AS proposal_comments,
        (SELECT count(*) FROM proposal_attachments) AS proposal_attachments,
        (SELECT COALESCE(sum(octet_length(file_content)),0) FROM proposal_attachments) AS proposal_attachment_bytes;
    '
    docker compose run --rm --no-deps -T -e "PGDATABASE=$name" migrate node --test scripts/permissions.test.mjs
    ;;
  *)
    printf '%s\n' 'Usage: database-backup.sh {backup DIRECTORY|verify FILE}' >&2
    exit 2
    ;;
esac
