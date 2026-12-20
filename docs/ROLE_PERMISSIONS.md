# Role permissions

| Role | How created | Sign in | Farm Store catalogue (read-only) | Internal farm data (herd, milk, supply, finance, analytics, reports, assistant) | Write data | Manage users |
|---|---|---|---|---|---|---|
| **Buyer** (public) | Register page | Yes | Yes | No | No | No |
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
