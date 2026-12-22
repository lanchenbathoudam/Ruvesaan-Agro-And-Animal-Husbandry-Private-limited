# Deploying DairyTrack

1. Get an Ubuntu server with Docker and rclone. Point your domain's DNS at it; open ports 80 and 443.
2. `git clone <repo> dairytrack && cd dairytrack`, then `cp .env.production.example .env` and fill it in.
3. `docker compose up -d --build --wait`. Caddy gets the TLS certificate itself.
4. `docker compose exec backend python manage.py createsuperuser`
5. `docker compose exec backend python manage.py check --deploy`
6. Run `rclone config`, set BACKUP_REMOTE, run `scripts/backup.sh` once, then add to `crontab -e`:
   `0 2 * * * /home/USER/dairytrack/scripts/backup.sh >> /home/USER/backup.log 2>&1`
7. Monthly: download a backup from the remote and run `scripts/restore-test.sh FILE`.
8. Point an uptime monitor with alerts at `https://YOUR-DOMAIN/health/`.

## Releases
Add GitHub secrets DEPLOY_SSH_KEY, DEPLOY_KNOWN_HOSTS (from `ssh-keyscan host`) and DEPLOY_TARGET (`user@host`).
Then `git tag v1.0.0 && git push origin v1.0.0`.

## Rollback
On the server: `git checkout <previous-tag> && docker compose up -d --build --wait`.
If the bad release changed the database, reverse its migrations first
(`docker compose exec backend python manage.py migrate APP NUMBER`) or restore a backup.
