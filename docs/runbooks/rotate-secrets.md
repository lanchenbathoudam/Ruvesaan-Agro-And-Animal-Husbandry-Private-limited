# Runbook: rotate secrets

All secrets live in `.env` on the server. Never commit it, and never paste a secret into chat or a ticket.

**Before any change:** `cp -p .env .env.old`. After the checks pass, update the offline copy and `rm .env.old`.
**To apply a change:** `docker compose up -d --wait` (a plain `restart` does not reload `.env`).
**To undo:** `cp -p .env.old .env`, then `docker compose up -d --wait`.

## Django secret key (`DJANGO_SECRET_KEY`)
Effect: **everyone is signed out**, and unused password-reset and verification links stop working.
Admin authenticator apps and recovery codes keep working. Do it outside milking hours.

1. `openssl rand -hex 32` and put the result in `DJANGO_SECRET_KEY`.
2. Apply. Sign in again to check.

## Database password (`POSTGRES_PASSWORD`)
Editing `.env` alone does **not** change the password of an existing database, and the app will fail to connect.

1. `openssl rand -hex 24` (letters and digits only).
2. Change it in the database. You are asked to type the new password twice:
   ```bash
   docker compose exec db psql -U postgres -c '\password postgres'
   ```
3. Put the same value in `POSTGRES_PASSWORD`, apply, and check `curl -fsS https://YOUR-DOMAIN/health/`.

The undo for this one is to run step 2 again with the old password, then restore `.env`.

## Email password (`EMAIL_HOST_PASSWORD`)
1. Create a new app password at the email provider. Update `.env` and apply.
2. Use **Forgot password** on your own account and check the email arrives. Then revoke the old password.

## AI key (`ANTHROPIC_API_KEY` or `GEMINI_API_KEY`)
1. Create a new key with the provider, update `.env`, apply.
2. Ask the assistant a question, then delete the old key.

## Backup storage
1. Create new credentials at the storage provider, run `rclone config` to update the remote.
2. `bash scripts/backup.sh`, confirm the file arrived, then revoke the old credentials.

## Deploy SSH key (GitHub)
1. On your computer: `ssh-keygen -t ed25519 -f deploy_key -N ''`
2. Add `deploy_key.pub` to `~/.ssh/authorized_keys` of the deploy user on the server.
3. Replace the GitHub secret `DEPLOY_SSH_KEY` with the contents of `deploy_key`.
4. Remove the old public key from `authorized_keys`, then delete both local key files.
5. The key is proven by the next tagged release, so keep your own SSH session open until then.

## Sentry DSN (`SENTRY_DSN`, `VITE_SENTRY_DSN`)
Create a new client key in Sentry and update `.env`. `VITE_SENTRY_DSN` is built into the web app, so apply with
`docker compose up -d --build --wait`. Then disable the old key.
