# Database Data Dictionary
## DAIRYTRACK: Dairy Farm Production & Management System

**Version:** 1.1.0 (December 2026). Matches the Django models and migrations.

Types are PostgreSQL types (SQLite is used only for local development). Defaults, `choices` and on-delete behaviour are applied by Django, not by the database. Third-party tables (token blacklist, login lockout, one-time passwords, sessions) are not listed.

---

## 1. `accounts_user` (User)
Login accounts and roles. Django also keeps `groups` / `user_permissions` join tables, not used for the app’s RBAC.

| Column | Type | Null | Default | Keys, references, values | Notes |
|---|---|:-:|---|---|---|
| `id` | BIGINT identity | No | auto | PK | — |
| `password` | VARCHAR(128) | No | — | — | Salted password hash |
| `last_login` | TIMESTAMPTZ | Yes | — | — | — |
| `is_superuser` | BOOLEAN | No | `False` | — | Treated as Administrator |
| `username` | VARCHAR(150) | No | — | unique | — |
| `first_name` | VARCHAR(150) | No | `''` | — | — |
| `last_name` | VARCHAR(150) | No | `''` | — | — |
| `email` | VARCHAR(254) | No | `''` | — | — |
| `is_staff` | BOOLEAN | No | `False` | — | Django admin access |
| `is_active` | BOOLEAN | No | `True` | — | — |
| `date_joined` | TIMESTAMPTZ | No | now | — | — |
| `role` | VARCHAR(20) | No | `RECORDER` | `ADMIN`, `RECORDER`, `VIEWER`, `BUYER` | Authorisation tier |
| `is_self_registered` | BOOLEAN | No | `False` | — | Signed up publicly; blocks internal farm data |
| `terms_accepted_at` | TIMESTAMPTZ | Yes | — | — | When terms were accepted |
| `terms_version` | VARCHAR(20) | No | `''` | — | Terms version accepted |
| `email_verified` | BOOLEAN | No | `False` | — | Required before a self-registered account can sign in |

---

## 2. `cows_cow` (Cow)
Permanent identity and current status of each animal.

| Column | Type | Null | Default | Keys, references, values | Notes |
|---|---|:-:|---|---|---|
| `id` | BIGINT identity | No | auto | PK | — |
| `cow_code` | VARCHAR(32) | No | — | unique | Ear tag / permanent code |
| `display_name` | VARCHAR(100) | No | — | — | Familiar barn name (e.g. Lakshmi, Gauri) |
| `breed` | VARCHAR(100) | No | `Mixed` | — | Breed specification (e.g. Holstein Friesian Cross, Jersey Cross, Sahiwal) |
| `joined_on` | DATE | No | today (IST) | — | Acquired or born |
| `status` | VARCHAR(20) | No | `ACTIVE` | indexed; `ACTIVE`, `DRY`, `SICK`, `INACTIVE` | Current status |
| `notes` | TEXT | No | `''` | — | Behavioral, lactation, or medical notes |
| `created_at` | TIMESTAMPTZ | No | on create | — | — |
| `updated_at` | TIMESTAMPTZ | No | on save | — | — |

---

## 3. `cows_healthevent` (HealthEvent)
Vaccinations, treatments, vet visits and check-ups, with an optional milk withdrawal date. API only (no screen yet).

| Column | Type | Null | Default | Keys, references, values | Notes |
|---|---|:-:|---|---|---|
| `id` | BIGINT identity | No | auto | PK | — |
| `cow_id` | BIGINT | No | — | indexed; → `cows_cow`, on delete CASCADE | — |
| `event_type` | VARCHAR(20) | No | — | indexed; `VACCINATION`, `TREATMENT`, `VET_VISIT`, `CHECKUP` | — |
| `event_date` | DATE | No | today (IST) | indexed | — |
| `title` | VARCHAR(150) | No | — | — | — |
| `medication` | VARCHAR(150) | No | `''` | — | — |
| `withdrawal_until` | DATE | Yes | — | — | Keep milk out of supply up to and including this date (informational: not enforced). Not before `event_date` |
| `notes` | TEXT | No | `''` | — | — |
| `recorded_by_id` | BIGINT | Yes | — | indexed; → `accounts_user`, on delete SET_NULL | — |
| `created_at` | TIMESTAMPTZ | No | on create | — | — |

---

## 4. `cows_breedingevent` (BreedingEvent)
Service, expected calving and dry-off dates. API only (no screen yet).

| Column | Type | Null | Default | Keys, references, values | Notes |
|---|---|:-:|---|---|---|
| `id` | BIGINT identity | No | auto | PK | — |
| `cow_id` | BIGINT | No | — | indexed; → `cows_cow`, on delete CASCADE | — |
| `service_date` | DATE | No | — | indexed | — |
| `sire` | VARCHAR(100) | No | `''` | — | — |
| `expected_calving_date` | DATE | Yes | — | — | Filled as service date + 283 days if blank |
| `dry_off_date` | DATE | Yes | — | — | Filled as expected calving − 60 days if blank |
| `actual_calving_date` | DATE | Yes | — | — | — |
| `status` | VARCHAR(20) | No | `BRED` | indexed; `BRED`, `CONFIRMED`, `CALVED`, `FAILED` | — |
| `notes` | TEXT | No | `''` | — | — |
| `created_at` | TIMESTAMPTZ | No | on create | — | — |

---

## 5. `production_milkcollection` (MilkCollection)
One row per date and session: lock state and optional whole-herd measured total.

| Column | Type | Null | Default | Keys, references, values | Notes |
|---|---|:-:|---|---|---|
| `id` | BIGINT identity | No | auto | PK | — |
| `collection_date` | DATE | No | today (IST) | indexed | Calendar date of milking session |
| `session` | VARCHAR(10) | No | — | `MORNING`, `EVENING` | Morning or Evening session |
| `recorded_at` | TIMESTAMPTZ | No | on create | — | Timestamp when session was initiated |
| `status` | VARCHAR(20) | No | `COMPLETED` | `OPEN`, `COMPLETED`, `LOCKED` | `LOCKED` freezes the session. Changed only by lock / unlock |
| `notes` | TEXT | No | `''` | — | Session-level weather or barn conditions |
| `measured_total_litres` | NUMERIC(8,2) | Yes | — | — | When set, replaces the per-cow sum in herd totals. 0–100000 via `set-total` |

**Constraints:** `milkcollection_measured_total_gte_0`: measured_total_litres IS NULL OR measured_total_litres >= 0; unique (collection_date, session)

---

## 6. `production_milkrecord` (MilkRecord)
One cow’s yield in one session.

| Column | Type | Null | Default | Keys, references, values | Notes |
|---|---|:-:|---|---|---|
| `id` | BIGINT identity | No | auto | PK | — |
| `cow_id` | BIGINT | No | — | indexed; → `cows_cow`, on delete PROTECT | The individual cow yielding milk |
| `collection_id` | BIGINT | Yes | — | indexed; → `production_milkcollection`, on delete SET_NULL | Set by batch entry; may be empty for single records |
| `production_date` | DATE | No | today (IST) | indexed | Date of milking |
| `session` | VARCHAR(10) | No | — | `MORNING`, `EVENING` | Morning or Evening session |
| `quantity_litres` | NUMERIC(6,2) | No | — | — | API maximum per session is `DAIRYTRACK_MAX_SESSION_LITRES` (45); warning above 20 |
| `entered_by_id` | BIGINT | Yes | — | indexed; → `accounts_user`, on delete SET_NULL | — |
| `notes` | VARCHAR(255) | No | `''` | — | Individual observations (e.g. calf nursed, teat check) |
| `created_at` | TIMESTAMPTZ | No | on create | — | — |
| `updated_at` | TIMESTAMPTZ | No | on save | — | — |

**Constraints:** `milkrecord_quantity_gte_0`: quantity_litres >= 0; unique (cow, production_date, session)

---

## 7. `supply_buyer` (Buyer)
Wholesale buyer, optionally linked to a portal login.

| Column | Type | Null | Default | Keys, references, values | Notes |
|---|---|:-:|---|---|---|
| `id` | BIGINT identity | No | auto | PK | — |
| `name` | VARCHAR(200) | No | — | unique | Wholesale buyer or cooperative name |
| `contact_person` | VARCHAR(150) | No | `''` | — | — |
| `phone` | VARCHAR(30) | No | `''` | — | — |
| `email` | VARCHAR(254) | No | `''` | — | — |
| `address` | TEXT | No | `''` | — | — |
| `is_active` | BOOLEAN | No | `True` | — | — |
| `user_id` | BIGINT | Yes | — | unique; → `accounts_user`, on delete SET_NULL | Portal login (role `BUYER`), linked by an administrator |
| `created_at` | TIMESTAMPTZ | No | on create | — | — |

---

## 8. `supply_milkrate` (MilkRate)
Price per litre by period.

| Column | Type | Null | Default | Keys, references, values | Notes |
|---|---|:-:|---|---|---|
| `id` | BIGINT identity | No | auto | PK | — |
| `rate_per_litre` | NUMERIC(7,2) | No | — | — | Agreed price per litre in local currency (Rupees), must be exact decimal |
| `effective_from` | DATE | No | — | indexed | Date from which this rate applies |
| `effective_to` | DATE | Yes | — | — | Empty = open-ended. Periods may not overlap (checked by the API) |
| `notes` | VARCHAR(255) | No | `''` | — | Contract agreement details or seasonal pricing notes |
| `created_at` | TIMESTAMPTZ | No | on create | — | — |

**Constraints:** `milkrate_rate_gt_0`: rate_per_litre > 0; `milkrate_to_not_before_from`: effective_to IS NULL OR effective_to >= effective_from

---

## 9. `supply_supplyrecord` (SupplyRecord)
Milk handed to a buyer, with the rate frozen at dispatch.

| Column | Type | Null | Default | Keys, references, values | Notes |
|---|---|:-:|---|---|---|
| `id` | BIGINT identity | No | auto | PK | — |
| `buyer_id` | BIGINT | No | — | indexed; → `supply_buyer`, on delete PROTECT | — |
| `rate_id` | BIGINT | Yes | — | indexed; → `supply_milkrate`, on delete SET_NULL | Rate row used |
| `supply_date` | DATE | No | — | indexed | Date milk was handed over to buyer |
| `session` | VARCHAR(15) | No | `FULL_DAY` | `MORNING`, `EVENING`, `FULL_DAY` | — |
| `quantity_litres` | NUMERIC(6,2) | No | — | — | Exact volume dispatched to buyer in litres |
| `rate_per_litre_applied` | NUMERIC(7,2) | No | — | — | Frozen; only admin recalculation changes it |
| `total_amount` | NUMERIC(10,2) | No | — | — | `quantity_litres × rate_per_litre_applied` |
| `fat_percent` | NUMERIC(4,2) | Yes | — | — | 0–15. Recorded only; does not affect price |
| `snf_percent` | NUMERIC(4,2) | Yes | — | — | 0–15. Recorded only; does not affect price |
| `notes` | TEXT | No | `''` | — | — |
| `created_at` | TIMESTAMPTZ | No | on create | — | — |

**Constraints:** `supplyrecord_quantity_gte_0`: quantity_litres >= 0; `supplyrecord_rate_applied_gt_0`: rate_per_litre_applied > 0; `supplyrecord_total_gte_0`: total_amount >= 0

---

## 10. `finance_payment` (Payment)
Money received from a buyer.

| Column | Type | Null | Default | Keys, references, values | Notes |
|---|---|:-:|---|---|---|
| `id` | BIGINT identity | No | auto | PK | — |
| `buyer_id` | BIGINT | No | — | indexed; → `supply_buyer`, on delete PROTECT | Buyer making the payment |
| `payment_date` | DATE | No | — | indexed | Not in the future |
| `amount` | NUMERIC(10,2) | No | — | — | API maximum `DAIRYTRACK_MAX_PAYMENT_AMOUNT` (5,000,000) |
| `method` | VARCHAR(20) | No | `BANK_TRANSFER` | `CASH`, `UPI`, `BANK_TRANSFER`, `CHEQUE` | — |
| `reference_no` | VARCHAR(100) | No | `''` | — | Transaction / cheque reference number |
| `notes` | TEXT | No | `''` | — | — |
| `created_at` | TIMESTAMPTZ | No | on create | — | — |

**Constraints:** `payment_amount_gt_0`: amount > 0

---

## 11. `finance_farmexpense` (FarmExpense)
Farm operating costs.

| Column | Type | Null | Default | Keys, references, values | Notes |
|---|---|:-:|---|---|---|
| `id` | BIGINT identity | No | auto | PK | — |
| `expense_date` | DATE | No | — | indexed | Date expense was incurred |
| `category` | VARCHAR(30) | No | `FEED` | `FEED`, `VETERINARY`, `MEDICINE`, `EQUIPMENT`, `LABOR`, `UTILITIES`, `TRANSPORT`, `OTHER` | — |
| `amount` | NUMERIC(10,2) | No | — | — | Exact expense amount in local currency (exact decimal) |
| `description` | VARCHAR(255) | No | — | — | Detailed description of the farm expense |
| `vendor` | VARCHAR(150) | No | `''` | — | Shop / supplier / person paid |
| `ai_categorized` | BOOLEAN | No | `False` | — | Category was suggested by the assistant |
| `entered_by_id` | BIGINT | Yes | — | indexed; → `accounts_user`, on delete SET_NULL | — |
| `created_at` | TIMESTAMPTZ | No | on create | — | — |

**Constraints:** `farmexpense_amount_gt_0`: amount > 0

---

## 12. `finance_expectedincome` (ExpectedIncome)
Expected income per month. A month with no row inherits the latest earlier one.

| Column | Type | Null | Default | Keys, references, values | Notes |
|---|---|:-:|---|---|---|
| `id` | BIGINT identity | No | auto | PK | — |
| `month` | DATE | No | — | unique | First day of the month |
| `amount` | NUMERIC(12,2) | No | — | — | Income expected for the month, in local currency |
| `note` | VARCHAR(255) | No | `''` | — | — |
| `set_by_id` | BIGINT | Yes | — | indexed; → `accounts_user`, on delete SET_NULL | — |
| `created_at` | TIMESTAMPTZ | No | on create | — | — |
| `updated_at` | TIMESTAMPTZ | No | on save | — | — |

**Constraints:** `expectedincome_amount_gt_0`: amount > 0

---

## 13. `finance_feeditem` (FeedItem)
Feed stock. API only (no screen yet). Not linked to expense rows.

| Column | Type | Null | Default | Keys, references, values | Notes |
|---|---|:-:|---|---|---|
| `id` | BIGINT identity | No | auto | PK | — |
| `name` | VARCHAR(120) | No | — | unique | — |
| `unit` | VARCHAR(30) | No | `kg` | — | — |
| `stock_quantity` | NUMERIC(10,2) | No | `0.00` | — | — |
| `reorder_level` | NUMERIC(10,2) | No | `0.00` | — | — |
| `unit_cost` | NUMERIC(10,2) | No | `0.00` | — | — |
| `updated_at` | TIMESTAMPTZ | No | on save | — | — |

**Constraints:** `feeditem_stock_gte_0`: stock_quantity >= 0; `feeditem_unit_cost_gte_0`: unit_cost >= 0

---

## 14. `store_product` (Product)
Farm Store catalogue item.

| Column | Type | Null | Default | Keys, references, values | Notes |
|---|---|:-:|---|---|---|
| `id` | BIGINT identity | No | auto | PK | — |
| `name` | VARCHAR(150) | No | — | — | — |
| `category` | VARCHAR(20) | No | `MILK` | indexed; `COW`, `MILK`, `DAIRY`, `DUNG`, `COMPOST`, `OTHER` | — |
| `unit` | VARCHAR(20) | No | `LITRE` | `HEAD`, `LITRE`, `KG`, `TRACTOR_LOAD`, `BAG`, `PIECE` | — |
| `unit_price` | NUMERIC(10,2) | No | — | — | Default selling price per unit in rupees |
| `track_stock` | BOOLEAN | No | `True` | — | Off = sell any quantity |
| `stock_quantity` | NUMERIC(10,2) | No | `0.00` | — | — |
| `cow_id` | BIGINT | Yes | — | unique; → `cows_cow`, on delete PROTECT | Livestock listing; selling it sets the cow to `INACTIVE` |
| `description` | VARCHAR(300) | No | `''` | — | — |
| `is_active` | BOOLEAN | No | `True` | indexed | — |
| `created_at` | TIMESTAMPTZ | No | on create | — | — |
| `updated_at` | TIMESTAMPTZ | No | on save | — | — |

**Constraints:** `product_unit_price_gt_0`: unit_price > 0; `product_stock_gte_0`: stock_quantity >= 0

---

## 15. `store_sale` (Sale)
A Farm Store sale.

| Column | Type | Null | Default | Keys, references, values | Notes |
|---|---|:-:|---|---|---|
| `id` | BIGINT identity | No | auto | PK | — |
| `product_id` | BIGINT | No | — | indexed; → `store_product`, on delete PROTECT | — |
| `sale_date` | DATE | No | — | indexed | — |
| `customer_name` | VARCHAR(150) | No | `''` | — | — |
| `customer_phone` | VARCHAR(30) | No | `''` | — | — |
| `quantity` | NUMERIC(10,2) | No | — | — | Fixed after saving |
| `unit_price` | NUMERIC(10,2) | No | — | — | Price actually charged, fixed after saving |
| `total_amount` | NUMERIC(12,2) | No | — | — | — |
| `payment_method` | VARCHAR(20) | No | `CASH` | `CASH`, `UPI`, `BANK_TRANSFER`, `CHEQUE` | — |
| `payment_status` | VARCHAR(10) | No | `PAID` | indexed; `PAID`, `PENDING` | — |
| `notes` | VARCHAR(300) | No | `''` | — | — |
| `sold_by_id` | BIGINT | Yes | — | indexed; → `accounts_user`, on delete SET_NULL | — |
| `created_at` | TIMESTAMPTZ | No | on create | — | — |

**Constraints:** `sale_quantity_gt_0`: quantity > 0; `sale_unit_price_gt_0`: unit_price > 0; `sale_total_gte_0`: total_amount >= 0

---

## 16. `assistant_assistantusage` (AssistantUsage)
Paid AI token use per farm-local day, for the daily cap.

| Column | Type | Null | Default | Keys, references, values | Notes |
|---|---|:-:|---|---|---|
| `id` | BIGINT identity | No | auto | PK | — |
| `date` | DATE | No | — | unique | — |
| `input_tokens` | BIGINT ≥ 0 | No | `0` | — | — |
| `output_tokens` | BIGINT ≥ 0 | No | `0` | — | — |
| `model_calls` | INTEGER ≥ 0 | No | `0` | — | — |

---

## 17. `audit_auditlog` (AuditLog)
Change history. There is no API to edit or delete rows.

| Column | Type | Null | Default | Keys, references, values | Notes |
|---|---|:-:|---|---|---|
| `id` | BIGINT identity | No | auto | PK | — |
| `user_id` | BIGINT | Yes | — | indexed; → `accounts_user`, on delete SET_NULL | User who triggered the mutation |
| `entity_name` | VARCHAR(50) | No | — | indexed | Entity model name (e.g. 'Cow', 'MilkRecord', 'SupplyRecord') |
| `record_id` | VARCHAR(50) | No | — | indexed | Primary key of the affected record |
| `action` | VARCHAR(20) | No | — | indexed; `CREATE`, `UPDATE`, `DELETE`, `STATUS_CHANGE` | — |
| `change_summary` | JSONB | No | `{}` | — | Old/new values or a summary of the action |
| `ip_address` | INET | Yes | — | — | Client IP address at the time of the action |
| `timestamp` | TIMESTAMPTZ | No | on create | indexed | Exact timestamp of the mutation event |

---

## Integrity rules enforced by the application

**Session locking.** A `production_milkcollection` row with `status = 'LOCKED'` freezes every milk record, the whole-herd total and the session row itself for that date and session. Changes through the API return HTTP 403. `POST /api/production/collections/{id}/lock/` (recorder or admin) locks; `POST .../unlock/` (admin only, `reason` of 5+ characters required) re-opens it as `COMPLETED`. Both write an `audit_auditlog` row with action `STATUS_CHANGE`. `status` can no longer be written through the normal create/update endpoints.

**Audit before/after.** Updates to payments, supply records, milk rates, buyers, expenses and milk collections write an `UPDATE` row whose `change_summary` is `{"label": ..., "changes": {field: {"old": ..., "new": ...}}}`. No row is written when nothing changed.

**Validation rules.**
- Payment and supply dates cannot be in the future.
- A single payment cannot exceed `DAIRYTRACK_MAX_PAYMENT_AMOUNT` (default 5,000,000.00).
- Rate periods cannot overlap and `effective_to` cannot be before `effective_from`. Creating a new open-ended rate that starts after the current open-ended rate closes the old one the day before (audited as `AUTO_CLOSED_BY_NEW_RATE`).

**Frozen dispatch rate.** `supply_supplyrecord.rate_per_litre_applied` and `total_amount` never change when a rate is added or edited. The API exposes `rate_per_litre_current` and `rate_changed_since` so a difference is visible. Only an admin can re-price, with `POST /api/supply/records/recalculate/` (`date_from`, `date_to`, optional `buyer`; preview by default, `dry_run=false` plus `reason` to apply). Each changed row writes an audit entry tagged `ADMIN_RECALCULATION`.

**Database check constraints.** `quantity_litres >= 0` (milk records, supply), `measured_total_litres` null or `>= 0`, `rate_per_litre > 0`, `rate_per_litre_applied > 0`, `total_amount >= 0`, payment and expense `amount > 0`, product `unit_price > 0` and `stock_quantity >= 0`, sale `quantity > 0`, `unit_price > 0`, `total_amount >= 0`, and rate `effective_to >= effective_from`.

**Data-quality command.** `python manage.py check_data_quality [--json] [--limit N] [--strict]` is read-only and lists orphaned or inconsistent rows. Run it before migrating an existing database, because a row that breaks a new constraint makes the migration fail.

**Delete protection.** A cow with milk records or a store listing, or a buyer with supplies or payments, cannot be deleted (HTTP 409). Deleting a cow that has neither **also deletes its health and breeding events**.
