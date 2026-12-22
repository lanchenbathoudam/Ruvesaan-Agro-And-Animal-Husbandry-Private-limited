# Admin two-factor login

The admin (`/ops-portal/`, or `DJANGO_ADMIN_URL`) needs a password and a one-time code.

## Enrol
1. On the server, in `backend/`: `python manage.py enrol_admin_2fa <username>`
2. In an authenticator app, choose "enter a setup key" and type the key shown (time-based).
3. Write the 10 recovery codes on paper and store them safely. They are not shown again by this command.
4. Sign in to the admin. Choose **authenticator** as the OTP device and enter the 6-digit code.

## Lost phone
Choose **recovery codes** as the OTP device and enter one unused code. Then run
`python manage.py enrol_admin_2fa <username> --reset`, which replaces the device and all codes.

## Lost phone and codes
Someone with server access runs the `--reset` command above.

## Notes
- Server clock must be accurate (NTP), or authenticator codes are rejected.
- This protects the admin only. The web app's login uses a password alone.
