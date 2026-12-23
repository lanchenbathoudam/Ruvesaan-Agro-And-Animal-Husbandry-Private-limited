# Role permissions

**Version:** 1.1.0 (December 2026). Enforced server-side in `backend/apps/accounts/permissions.py` and the views.

## Account types

| Account | How created | What it can reach |
|---|---|---|
| **Admin** (role `ADMIN`, or any superuser) | Admin, `createsuperuser` | Everything except the buyer portal |
| **Recorder** | Admin | Internal farm data, read and write, with the limits below |
| **Staff Viewer** | Admin | Internal farm data, read-only, plus the assistant |
| **Public Viewer** | Register page | Product catalogue and own account only |
| **Buyer** | Register page or admin | Product catalogue, own account, and own portal once linked |

"Public" means `is_self_registered = True`. Such accounts must verify their email before signing in. An admin promoting one to Recorder or Admin clears the flag.

## Permission matrix

"Viewer" means staff Viewer. Public Viewers have **No** in every row except the last three.

| Area | Action | Admin | Recorder | Viewer | Buyer |
|---|---|:-:|:-:|:-:|:-:|
| Cows | View | Yes | Yes | Yes | No |
| Cows | Add, edit, delete | Yes | Yes | No | No |
| Health and breeding events (API) | View | Yes | Yes | Yes | No |
| Health and breeding events (API) | Add, edit, delete | Yes | Yes | No | No |
| Milk records and session totals | View | Yes | Yes | Yes | No |
| Milk records and session totals | Add, edit, delete (unlocked sessions) | Yes | Yes | No | No |
| Milking session | Lock | Yes | Yes | No | No |
| Milking session | Unlock (reason required) | Yes | No | No | No |
| Buyers and supply records | View | Yes | Yes | Yes | No |
| Buyers and supply records | Add, edit, delete | Yes | Yes | No | No |
| Buyer portal login | Link / unlink | Yes | No | No | No |
| Milk rate | View | Yes | Yes | Yes | No |
| Milk rate | Add, edit, delete | Yes | No | No | No |
| Past supply totals | Recalculate | Yes | No | No | No |
| Payments, expenses, expected income | View | Yes | Yes | Yes | No |
| Payments, expenses, expected income | Add, edit, delete | Yes | Yes | No | No |
| Feed inventory (API) | View | Yes | Yes | Yes | No |
| Feed inventory (API) | Add, edit, delete | Yes | Yes | No | No |
| Farm Store products and sales | View (with price and stock) | Yes | Yes | Yes | No |
| Farm Store products and sales | Add, edit, restock, sell (no delete) | Yes | Yes | No | No |
| Analytics, reports, exports | View and download | Yes | Yes | Yes | No |
| AI assistant and expense insights | Ask / view (assistant is read-only) | Yes | Yes | Yes | No |
| Users | List, create, edit role, deactivate | Yes | No | No | No |
| Audit log, backup status | View | Yes | No | No | No |
| Buyer portal | Own details, balance, supplies, payments | No | No | No | Yes, own only |
| Product catalogue | View (no price, stock or livestock) | Yes | Yes | Yes | Yes |
| Own account | Sign in, change or reset password | Yes | Yes | Yes | Yes |

## Rules on user management
* Admins cannot change their own role or deactivate themselves, and the last active admin cannot be removed.
* Only a superuser can change a superuser.
* Changing a role or deactivating an account revokes its refresh tokens. Accounts are never deleted through the API.
* The Django admin (`DJANGO_ADMIN_URL`, default `/ops-portal/`) is separate, needs a one-time code, and is covered in [ADMIN_2FA.md](ADMIN_2FA.md).

## Buyer portal
* The buyer is always the one linked to the signed-in account; no buyer id appears in any portal URL.
* An unlinked Buyer account gets 404. One account links to at most one buyer and vice versa.
* Internal notes are never returned. Buyer accounts are blocked from every staff API.

## Public catalogue
`GET /api/store/catalogue/` returns active non-livestock products: id, name, category, unit label, description.
To change this, edit `CatalogueView` or `CatalogueProductSerializer`.

## Tests
`backend/tests/test_role_permissions.py`, `test_registration.py`, `test_phase3_buyer_portal.py`, `test_phase3_user_management.py`, `test_phase2_data_integrity.py`.
