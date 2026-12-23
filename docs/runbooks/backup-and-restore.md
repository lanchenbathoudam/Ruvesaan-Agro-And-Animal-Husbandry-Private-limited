# Runbook: backup and restore

## Check that backups are running (weekly)
1. Sign in as an admin and open **Settings**. The last backup time should be under 26 hours old.
2. On the server: `tail -20 ~/backup.log` and `ls -lh backups/`.
3. Check the newest file is also off-site: `rclone ls REMOTE` (`REMOTE` is `BACKUP_REMOTE` in `.env`).

## Take a backup now
```bash
bash scripts/backup.sh
```
It saves `backups/dairytrack-DATE-TIME.dump`, copies it off-site and updates the time in Settings.
Local copies older than 14 days are deleted. Off-site copies are never deleted by the script.

**The backup holds the database only.** Keep a copy of `.env` somewhere safe and offline (a password manager).
Dumps are not encrypted by the script, so restrict access to the remote or use an `rclone crypt` remote.

## Monthly restore drill
This uses a scratch database and does not touch live data.
```bash
rclone lsf REMOTE                          # pick the newest file
rclone copy REMOTE/FILE.dump backups/
bash scripts/restore-test.sh backups/FILE.dump
```
Pass: it ends with `Restore OK`. Record the date and file name.

## Restore the live database
**Everything entered after the backup was taken will be missing.** Get the owner's agreement first.

1. On a new server, do steps 1–3 of [DEPLOY.md](../DEPLOY.md) with the saved `.env`, and run `rclone config`.
2. Fetch the dump (`rclone copy REMOTE/FILE.dump backups/`) and test it with `restore-test.sh`.
3. Stop the app, leaving the database running:
   ```bash
   docker compose stop web backend
   ```
4. Keep a copy of the current data (skip only if the database cannot be read):
   ```bash
   mkdir -p backups
   docker compose exec -T db pg_dump -U postgres -Fc dairytrack > backups/before-restore-$(date +%F-%H%M).dump
   ```
5. Load the backup into a new database:
   ```bash
   docker compose exec -T db createdb -U postgres dairytrack_new
   docker compose exec -T db pg_restore -U postgres --exit-on-error -d dairytrack_new < backups/FILE.dump
   ```
   If this fails, stop here: live data is unchanged. Run `docker compose exec -T db dropdb -U postgres dairytrack_new`,
   then `docker compose up -d --wait`, and try an older dump.
6. Swap the databases. The old one is kept as `dairytrack_old`.
   ```bash
   docker compose exec -T db psql -U postgres -v ON_ERROR_STOP=1 -c 'ALTER DATABASE dairytrack RENAME TO dairytrack_old'
   docker compose exec -T db psql -U postgres -v ON_ERROR_STOP=1 -c 'ALTER DATABASE dairytrack_new RENAME TO dairytrack'
   ```
7. Start the app (it applies any newer migrations), then check it:
   ```bash
   docker compose up -d --wait
   docker compose exec backend python manage.py check_data_quality
   ```
8. Sign in and check the latest milk records, supply and payments. Re-enter anything missing from paper notes.
9. After a few days, if all is well:
   `docker compose exec -T db dropdb -U postgres dairytrack_old`

**To undo the swap:** stop `web` and `backend`, rename `dairytrack` to `dairytrack_bad` and `dairytrack_old` to
`dairytrack` (same commands as step 6), then `docker compose up -d --wait`.
