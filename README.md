# DairyTrack

Farm management web app for a family dairy farm: milk entry, cow register, wholesale supply and payments, farm store, expenses, reports, and a read-only portal for buyers.

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS 4
- **Backend:** Django 5.2, Django REST Framework, JWT in HttpOnly cookies
- **Database:** SQLite for local development, PostgreSQL 16 in production
- **Production:** Docker Compose (PostgreSQL, Gunicorn, Caddy with automatic HTTPS)

## Run it locally

You need **Python 3.12**, **Node.js 22** and Git. Use two terminals.

### 1. Backend (terminal 1)

```bash
cd backend
python -m venv venv
source venv/bin/activate          # Windows PowerShell: .\venv\Scripts\Activate.ps1
pip install -r requirements.txt
cp .env.example .env              # Windows: copy .env.example .env
python -c "import secrets; print(secrets.token_urlsafe(50))"
```

Edit `backend/.env` before going on. Without these two lines the app will not work locally:

```ini
DJANGO_SECRET_KEY=<paste the value printed above>
DJANGO_DEBUG=True
```

`DJANGO_DEBUG=True` allows plain HTTP, prints emails to this terminal and permits demo data.

```bash
python manage.py migrate
python manage.py seed_dairytrack --demo --password "Choose-A-Dev-Password-42"
python manage.py runserver
```

Check it: http://127.0.0.1:8000/health/ returns `{"status": "ok"}`.

### 2. Frontend (terminal 2)

```bash
cd frontend
npm ci
npm run dev
```

Open http://localhost:5173/login. The dev server forwards `/api` to the backend on port 8000.

### 3. Sign in

| Username | Role | What it can do |
|---|---|---|
| `owner` | Farm Administrator | Everything, including users and contract rates |
| `recorder` | Milking Recorder | Add and edit farm records; cannot change the contract rate |
| `viewer` | Read-only staff | View farm data |
| `demo_viewer` | Public viewer | Welcome page only (demo data only) |
| `demo_buyer` | Buyer | Buyer portal; an admin must link it to a buyer first (demo data only) |

All use the password you passed to the seed command.

## The `seed_dairytrack` command

```bash
python manage.py seed_dairytrack [--demo] [--password PASSWORD]
```

| Option | Effect |
|---|---|
| (none) | Creates `owner`, `recorder` and `viewer` |
| `--demo` | Also adds 15 cows, 7 days of milk and supply, a buyer and rate, payments, store products and sales, expenses, and the two public demo accounts. Refused when `DJANGO_DEBUG=False` |
| `--password` | Password for the new accounts. Required when `DJANGO_DEBUG=False`. If left out in development, one is generated and printed once |

It is safe to run again. Existing accounts keep their passwords; use `python manage.py changepassword owner` to change one.

Without `--demo`, add a contract milk rate before entering any supply.

## Pages

| Path | Page | Who |
|---|---|---|
| `/`, `/terms`, `/privacy` | Public website and legal pages | Anyone |
| `/login`, `/register` | Sign in and public sign-up | Anyone |
| `/forgot-password`, `/reset-password`, `/verify-email` | Account recovery and email verification | Anyone |
| `/welcome` | Landing page for self-registered accounts | Public accounts |
| `/portal` | Own supplies, payments and balance | Buyers |
| `/dashboard` | Today's figures and trends | Farm staff |
| `/cows` | Herd register | Farm staff |
| `/milk-entry` | Morning and evening session entry | Farm staff (Viewer cannot save) |
| `/records` | Milk history | Farm staff |
| `/analytics` | Period summaries and cow rankings | Farm staff |
| `/supply` | Buyers, rates, dispatch and reconciliation | Farm staff |
| `/payments` | Buyer payments and balance | Farm staff |
| `/store` | Farm Store products and sales | Farm staff |
| `/expenses`, `/expenses/ai` | Expenses and spending insights | Farm staff |
| `/reports` | PDF, Excel and CSV exports | Farm staff |
| `/assistant` | Questions about farm data (read-only) | Farm staff |
| `/settings` | Farm settings, language (English/Hindi), password | Farm staff |
| `/users` | Add, edit and deactivate users (no menu link; type the address) | Admin |

`/lab` is a component gallery that exists only in development builds. The roles are described in [docs/ROLE_PERMISSIONS.md](docs/ROLE_PERMISSIONS.md).

## Backend apps

All are in `backend/apps/`. API paths are listed at `/api/` (sign in first).

| App | Covers | API prefix |
|---|---|---|
| `accounts` | Users, roles, login, registration, email verification, passwords | `/api/auth/` |
| `cows` | Herd, health events, breeding events | `/api/cows/` |
| `production` | Milking sessions and records, session locking | `/api/production/` |
| `supply` | Buyers, rates, supply, reconciliation, buyer portal | `/api/supply/`, `/api/portal/` |
| `finance` | Payments, expenses, expected income, feed stock | `/api/finance/` |
| `store` | Products, sales, public catalogue | `/api/store/` |
| `analytics` | Dashboard and period analytics | `/api/analytics/` |
| `reports` | PDF, Excel and CSV exports | `/api/reports/` |
| `audit` | Change history | `/api/audit/` |
| `assistant` | Data assistant and usage limits | `/api/assistant/` |

Settings, `/health/` and backup status are in `backend/config/`.

## Environment variables

Local development reads `backend/.env` (template: `backend/.env.example`). Production reads `.env` in the repository root (template: `.env.production.example`). Never commit either file.

| Variable | Purpose | Default |
|---|---|---|
| `DJANGO_SECRET_KEY` | Required | none |
| `DJANGO_DEBUG` | Development mode | `False` |
| `DJANGO_ALLOWED_HOSTS` | Host names served | local hosts in debug, else none |
| `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS` | Web app addresses | `localhost:5173` in debug, else none |
| `DATABASE_URL` | PostgreSQL connection; empty means SQLite | empty |
| `DJANGO_TIME_ZONE` | What "today" means | `Asia/Kolkata` |
| `DJANGO_ADMIN_URL` | Django admin path | `ops-portal/` |
| `FRONTEND_URL` | Base of links in emails | `http://localhost:5173` |
| `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `DEFAULT_FROM_EMAIL` | SMTP (production) | port `587` |
| `ASSISTANT_PROVIDER` | `offline`, `ollama`, `gemini` or `anthropic` | `anthropic` if unset (`.env.example` sets `offline`) |
| `ANTHROPIC_API_KEY`, `GEMINI_API_KEY` | Key for a paid provider | empty |
| `SENTRY_DSN`, `VITE_SENTRY_DSN` | Error reporting, backend and frontend | empty (off) |

`backend/.env.example` documents the lockout, rate-limit, milk-limit and payment-limit settings.

## Tests and checks

```bash
# backend (virtual environment active)
pip install -r requirements-dev.txt
python manage.py test tests
coverage run --source=apps,config manage.py test tests
coverage report --fail-under=85

# frontend
npm run typecheck
npm run lint
npm test
npm run build

# browser tests (first run downloads the browsers)
npx playwright install chromium webkit firefox
npx playwright test
```

CI (`.github/workflows/ci.yml`) runs on pushes and pull requests to `main` and `hardening`, against PostgreSQL, and also runs `bandit`, `pip-audit` and `npm audit`.

## Maintenance commands

Run from `backend/`, or in production with `docker compose exec backend` in front.

| Command | Purpose |
|---|---|
| `python manage.py check_data_quality [--strict]` | Read-only report of inconsistent data. Demo data produces a warning about records with no collection session |
| `python manage.py send_missing_entry_alerts [--session MORNING] [--dry-run]` | Emails admins the active cows with no milk record. Nothing schedules it; add a cron job |
| `python manage.py enrol_admin_2fa USERNAME [--reset]` | Two-factor login for the Django admin |

## Deploy to production

You need an Ubuntu server with Docker (Compose plugin), Git and rclone, a domain pointing to it, and ports 80 and 443 open.

```bash
git clone <repository-url> dairytrack
cd dairytrack
cp .env.production.example .env
```

1. Fill in `.env`: replace `farm.example.com` everywhere, set `DJANGO_SECRET_KEY`, set `POSTGRES_PASSWORD` (letters and digits only) and the email settings.
2. Add `ASSISTANT_PROVIDER=offline` to `.env`, or a paid provider and its key (see Known gaps first).
3. Start the app. Migrations run automatically and Caddy obtains the certificate.
   ```bash
   docker compose up -d --build --wait
   ```
4. Create the first administrator and check the configuration.
   ```bash
   docker compose exec backend python manage.py createsuperuser
   docker compose exec backend python manage.py enrol_admin_2fa <username>
   docker compose exec backend python manage.py check --deploy
   ```
5. Open `https://YOUR-DOMAIN/login`. Django admin is at `/ops-portal/` ([2FA guide](docs/ADMIN_2FA.md)).

### Backups and monitoring

1. Run `rclone config`, set `BACKUP_REMOTE` in `.env`, then run `scripts/backup.sh` once.
2. Schedule it with `crontab -e`:
   ```
   0 2 * * * /home/USER/dairytrack/scripts/backup.sh >> /home/USER/backup.log 2>&1
   ```
3. Monthly, download a backup and run `scripts/restore-test.sh FILE`.
4. Point an uptime monitor at `https://YOUR-DOMAIN/health/`.

### Releases and rollback

`.github/workflows/deploy.yml` builds, tests and deploys over SSH when a `v*` tag is pushed. The server checkout must be at `~/dairytrack`. Add the GitHub secrets `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS` (from `ssh-keyscan HOST`) and `DEPLOY_TARGET` (`user@host`), then:

```bash
git tag v1.0.0
git push origin v1.0.0
```

To roll back, on the server:

```bash
git checkout <previous-tag>
docker compose up -d --build --wait
```

If the bad release changed the database, first reverse its migrations (`docker compose exec backend python manage.py migrate APP NUMBER`) or restore a backup.

## Known gaps

- **Assistant usage table is never created.** `backend/apps/assistant/migrations/` has no `__init__.py`, so `migrate` skips it. Tests still pass because Django creates the table in the test database. Paid providers need this table for the daily token cap.
- **Offline milk entry is not active.** A queue helper and `public/sw.js` exist, but the app does not use or register them. Saving needs a connection.
- **No screens** yet for health events, breeding events or feed stock; these exist in the API only.

## Data rules

- Money and litres use `Decimal`, never floating point.
- One milk record per cow, date and session.
- Each supply record keeps the rate applied at the time.
- Changes to financial and farm records are written to the audit log.

## More documentation

[SRS](docs/SRS.md) · [Architecture](docs/ARCHITECTURE.md) · [Decision log](docs/DECISION_LOG.md) · [ERD](docs/ERD.md) · [Data dictionary](docs/DATA_DICTIONARY.md) · [Role permissions](docs/ROLE_PERMISSIONS.md) · [Deploy](docs/DEPLOY.md) · [Admin 2FA](docs/ADMIN_2FA.md)
