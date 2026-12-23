# DairyTrack runbooks

| Runbook | Use it when |
|---|---|
| [Backup and restore](backup-and-restore.md) | Checking backups, the monthly drill, or recovering data |
| [Rotate secrets](rotate-secrets.md) | A secret leaked, someone with server access left, or a yearly refresh |
| [Add a user](add-a-user.md) | Someone joins, leaves or cannot sign in |
| [Handle an incident](handle-an-incident.md) | The site is down, data looks wrong or an account is misused |

Server commands run on the server, in the `dairytrack` folder (where `docker-compose.yml` is).
Before you start, know the server address, how to SSH in, and where the offline copy of `.env` is kept.

## Sign-off
A runbook counts as verified once someone other than its author has followed it on the real system
(or a staging copy) and every step worked. Fix any step that did not, then record it here.

| Runbook | Followed by | Date | Problems found |
|---|---|---|---|
| Backup and restore | | | |
| Rotate secrets | | | |
| Add a user | | | |
| Handle an incident | | | |
