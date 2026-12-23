# Runbook: handle an incident

## First five minutes
1. Write down the time, what you saw and who reported it. Add to these notes as you go.
2. Tell the owner. Barn staff record milk **on paper** (date, session, cow, litres) until told otherwise;
   do not rely on offline entry in the app.
3. Pick the section below. Do not delete logs, containers or volumes. **Never run `docker compose down -v`: it deletes the database.**

## Site is down
```bash
curl -i https://YOUR-DOMAIN/health/        # 200 = app and database fine
docker compose ps
docker compose logs --since 30m backend web db
df -h
```
| Finding | Action |
|---|---|
| A service is stopped or unhealthy | `docker compose up -d --wait` |
| Disk full | Copy old files in `backups/` off the server, then remove them; `docker image prune` |
| Started after a release | Roll back: see [DEPLOY.md](../DEPLOY.md#rollback) |
| Database will not start | Do not delete anything. Follow [Backup and restore](backup-and-restore.md) on a new server |
| Certificate error | Check DNS points to the server and ports 80/443 are open; read `web` logs |
| Nothing above | Reboot the server, then check again |

## An account is misused or a device is lost
1. Go to `https://YOUR-DOMAIN/users` and deactivate the account. This ends its sessions.
2. Open the audit log (admin only, `/api/audit/`) and list what that user changed.
   It does not capture everything (see SRS section 6.2), so also check recent records by hand.
3. Correct wrong records in the app.
4. Before reactivating, set a new password while the account is still deactivated:
   `docker compose exec backend python manage.py changepassword USERNAME`

## A secret or the server may be exposed
1. Take a backup for evidence: `bash scripts/backup.sh`. Keep earlier backups too.
2. Follow [Rotate secrets](rotate-secrets.md) for each exposed secret. Rotating the Django key signs everyone out.
3. If someone may have had server access, rebuild on a new server and rotate **all** secrets.
4. If personal data may have been accessed, the owner must get legal advice promptly on who to notify.
   In India, report cyber security incidents to CERT-In; its deadline is very short (6 hours).

## Data looks wrong
1. Stop editing the affected dates. Lock the milking session if it is being overwritten.
2. `docker compose exec backend python manage.py check_data_quality`
3. Compare with paper notes and the audit log, and correct records in the app.
4. Restore a backup only for widespread damage, because later entries are lost.

## Errors but the site is up
Check Sentry (if configured) and `docker compose logs --since 1h backend`. Note the time and the action that failed.

## Afterwards
Within a week, record what happened, the cause, what was lost, and one change that would prevent a repeat.
