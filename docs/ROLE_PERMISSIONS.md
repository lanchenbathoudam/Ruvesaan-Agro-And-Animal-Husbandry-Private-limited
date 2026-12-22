# Role permissions

| Role | How created | Sign in | Farm Store catalogue (read-only) | Internal farm data (herd, milk, supply, finance, analytics, reports, assistant) | Write data | Manage users |
|---|---|---|---|---|---|---|
| **Buyer** (public) | Register page | Yes | Yes | No (own data only, once linked, see Buyer portal) | No | No |
| **Viewer** (public) | Register page (or admin) | Yes | Yes | No | No | No |
| **Viewer** (staff) | Created by an admin | Yes | Yes | Read-only | No | No |
| **Recorder** | Created by an admin | Yes | Yes | Yes | Yes (milk, cows, supply, store) | No |
| **Admin** | Created by an admin | Yes | Yes | Yes | Yes | Yes |

"Public" means `is_self_registered = True`. The line is enforced in `backend/apps/accounts/permissions.py`
(`IsFarmStaff`, `IsRecorderOrAdmin`, `IsReadOnlyOrRecorderAdmin`).

## What the public catalogue shows
`GET /api/store/catalogue/` returns active products as: id, name, category, unit label, description.
It never returns price, stock, cost, or any cow/livestock listing.

## Changing the rules
* Show livestock in the catalogue: remove the `.exclude(category=Product.Category.COW)` line in `CatalogueView`.
* Show prices/stock to public accounts: add the fields to `CatalogueProductSerializer`.
* Tests that lock this in: `backend/tests/test_role_permissions.py` and `backend/tests/test_registration.py`.

## Phase 2 additions

| Action | Admin | Recorder | Viewer / Buyer |
|---|---|---|---|
| Lock a milking session | Yes | Yes | No |
| Unlock a session (reason required, audited) | Yes | No | No |
| Edit records in a locked session | No (unlock first) | No | No |
| Recalculate past supply totals | Yes | No | No |

## Phase 3.5: Buyer portal

A **Buyer** account (role `BUYER`, public or created by an admin) can see only the data of the one wholesale
buyer an administrator has linked to it. It is read-only.

| Action | Admin | Recorder | Viewer | Buyer |
|---|---|---|---|---|
| Link / unlink a Buyer account to a buyer (`POST /api/supply/buyers/{id}/link-user/`, `.../unlink-user/`, audited) | Yes | No | No | No |
| Read own details, balance, supplies, payments (`/api/portal/me/`, `/supplies/`, `/payments/`) | No (403) | No (403) | No (403) | Yes |

* The portal has no buyer id in any URL or query string: the buyer is always the one linked to the signed-in account, so one buyer can never request another's data.
* A Buyer account that is not linked yet gets 404 with a message asking them to contact the farm.
* Buyers see date, session, litres, the rate applied and the amount for each supply, and date, method, reference and amount for each payment. Internal notes are never returned.
* One account links to at most one buyer and one buyer to at most one account. To move a login, unlink it first.
* If a linked account's role is changed away from Buyer the portal stops working for it (403) straight away; an admin can then unlink it.
* Buyers are sent to `/portal` after sign-in. They are also blocked from every staff API (`IsFarmStaff`).
* Tests: `backend/tests/test_phase3_buyer_portal.py`, `frontend/src/pages/PortalPage.test.tsx`.
