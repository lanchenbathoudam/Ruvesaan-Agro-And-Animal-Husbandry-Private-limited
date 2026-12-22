#!/usr/bin/env bash
# Monthly drill: restore a dump into a scratch database. Usage: restore-test.sh FILE
set -euo pipefail
file=$(realpath "$1")
cd "$(dirname "$0")/.."
run() { docker compose exec -T db "$@"; }
run dropdb -U postgres --if-exists restore_test
run createdb -U postgres restore_test
run pg_restore -U postgres --exit-on-error -d restore_test < "$file"
run psql -U postgres -d restore_test -c 'SELECT count(*) AS migrations FROM django_migrations'
run dropdb -U postgres restore_test
echo "Restore OK"
