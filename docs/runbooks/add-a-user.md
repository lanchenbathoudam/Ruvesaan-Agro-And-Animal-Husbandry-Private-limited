# Runbook: add a user

## Choose the role
| Person | Role |
|---|---|
| Milks and records | Recorder |
| Only looks at figures (accountant, family) | Viewer |
| Owner or manager | Administrator (give to as few people as possible) |
| Wholesale buyer | Buyer |

Details: [ROLE_PERMISSIONS.md](../ROLE_PERMISSIONS.md).

## Add the account (any administrator, in the web app)
1. Go to `https://YOUR-DOMAIN/users` (there is no menu link) and choose **Add user**.
2. Fill in name, username, email, a temporary password and the role. Each person gets their own account.
3. Give the username and temporary password to the person directly.
4. Ask them to sign in and change the password in **Settings → Change password**.

## Extra step for a Buyer
Creating the account is not enough. Open **Supply**, find the buyer, and under **Buyer portal login** choose the
account and select **Link** (administrators only).

## When someone leaves or loses a phone
Go to `/users` and deactivate the account. They are signed out and cannot sign in. Do not reuse accounts.

## Cannot sign in
* **Too many attempts:** wait 15 minutes, or run `docker compose exec backend python manage.py axes_reset_username USERNAME`.
* **Forgot password:** use **Forgot password** on the sign-in page (needs a correct email on the account).
* **Public sign-up not verified:** on `/users`, use **Mark email as verified** after confirming who they are.

## First administrator, or all administrators locked out
```bash
docker compose exec backend python manage.py createsuperuser
```

## Django admin access (rarely needed)
It needs a staff account and a one-time code. The **Add user** screen does not make staff accounts; use
`createsuperuser`, then `docker compose exec backend python manage.py enrol_admin_2fa USERNAME`.
See [ADMIN_2FA.md](../ADMIN_2FA.md).
