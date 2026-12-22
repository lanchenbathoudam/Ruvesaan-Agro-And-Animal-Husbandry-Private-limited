#!/usr/bin/env bash
# Daily off-site backup. Run from cron on the server.
set -euo pipefail
cd "$(dirname "$0")/.."
REMOTE=$(grep '^BACKUP_REMOTE=' .env | cut -d= -f2-)
[ -n "$REMOTE" ] || { echo "BACKUP_REMOTE is not set" >&2; exit 1; }
umask 077
mkdir -p backups
file="backups/dairytrack-$(date +%F-%H%M).dump"
docker compose exec -T db pg_dump -U postgres -Fc dairytrack > "$file"
rclone copy "$file" "$REMOTE"
docker compose exec -T backend sh -c 'date -Iseconds > status/last_backup.txt'
find backups -name '*.dump' -mtime +14 -delete
