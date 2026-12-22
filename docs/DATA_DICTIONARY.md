# Database Data Dictionary
## DAIRYTRACK: Dairy Farm Production & Management System

---

## 1. Table: `accounts_user`
Stores application user accounts and role assignments.

| Column Name | Data Type | Nullable | Default | Constraints / References | Description |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `id` | `BIGSERIAL` | No | Auto | Primary Key | Unique user record identifier |
| `username` | `VARCHAR(150)` | No | — | Unique, Indexed | Login username |
| `email` | `VARCHAR(254)` | Yes | — | — | User email address |
| `password` | `VARCHAR(128)` | No | — | — | Salted argon2/pbkdf2 hash |
| `role` | `VARCHAR(20)` | No | `'RECORDER'` | `'ADMIN'`, `'RECORDER'`, `'VIEWER'` | Role for RBAC authorization |
| `first_name` | `VARCHAR(150)` | Yes | `''` | — | Given name |
| `last_name` | `VARCHAR(150)` | Yes | `''` | — | Family name |
| `is_active` | `BOOLEAN` | No | `TRUE` | — | Account enabled flag |
| `is_staff` | `BOOLEAN` | No | `FALSE` | — | Django admin access |
| `date_joined` | `TIMESTAMPTZ` | No | `NOW()` | — | Account creation timestamp |

---

## 2. Table: `cows_cow`
Stores the permanent identity and operational status of each cow on the farm.

| Column Name | Data Type | Nullable | Default | Constraints / References | Description |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `id` | `BIGSERIAL` | No | Auto | Primary Key | Unique cow record identifier |
| `cow_code` | `VARCHAR(32)` | No | — | Unique, Indexed | Permanent physical ear tag / code |
| `display_name` | `VARCHAR(100)` | No | — | — | Familiar cow name (e.g. Lakshmi) |
| `breed` | `VARCHAR(100)` | Yes | `'Mixed'` | — | Cow breed (Jersey, HF, etc.) |
| `joined_on` | `DATE` | No | `CURRENT_DATE` | — | Date acquired or born on farm |
| `status` | `VARCHAR(20)` | No | `'ACTIVE'` | `'ACTIVE'`, `'DRY'`, `'SICK'`, `'INACTIVE'` | Current milking status |
| `notes` | `TEXT` | Yes | `''` | — | Veterinary or behavioral notes |
| `created_at` | `TIMESTAMPTZ` | No | `NOW()` | — | Registration timestamp |
| `updated_at` | `TIMESTAMPTZ` | No | `NOW()` | — | Last profile update timestamp |

---

## 3. Table: `production_milkcollection`
Represents the morning or evening collection session container.

| Column Name | Data Type | Nullable | Default | Constraints / References | Description |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `id` | `BIGSERIAL` | No | Auto | Primary Key | Collection session identifier |
| `collection_date` | `DATE` | No | — | Index | Calendar date of milking |
| `session` | `VARCHAR(10)` | No | — | `'MORNING'`, `'EVENING'` | Milking session of the day |
| `recorded_at` | `TIMESTAMPTZ` | No | `NOW()` | — | When session data was entered |
| `status` | `VARCHAR(20)` | No | `'COMPLETED'` | `'OPEN'`, `'COMPLETED'`, `'LOCKED'` | Session submission state |
| `notes` | `TEXT` | Yes | `''` | — | Session-level observations |

**Composite Unique Index:** `(collection_date, session)`

---

## 4. Table: `production_milkrecord`
Stores individual yield for a single cow during a specific milking session.

| Column Name | Data Type | Nullable | Default | Constraints / References | Description |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `id` | `BIGSERIAL` | No | Auto | Primary Key | Unique record identifier |
| `cow_id` | `BIGINT` | No | — | FK $\rightarrow$ `cows_cow(id)` ON DELETE PROTECT | Producing cow reference |
| `collection_id` | `BIGINT` | Yes | `NULL` | FK $\rightarrow$ `production_milkcollection(id)` | Parent collection session |
| `production_date` | `DATE` | No | — | Index | Date of milking |
| `session` | `VARCHAR(10)` | No | — | `'MORNING'`, `'EVENING'` | Morning or Evening session |
| `quantity_litres` | `NUMERIC(6, 2)` | No | — | `CHECK(quantity_litres >= 0.00)` | Milk quantity in litres (exact decimal) |
| `entered_by_id` | `BIGINT` | Yes | `NULL` | FK $\rightarrow$ `accounts_user(id)` ON DELETE SET NULL | Staff member who entered record |
| `notes` | `VARCHAR(255)` | Yes | `''` | — | Specific observation on this yield |
| `created_at` | `TIMESTAMPTZ` | No | `NOW()` | — | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | No | `NOW()` | — | Last modification timestamp |

**Composite Unique Constraint:** `(cow_id, production_date, session)`  
*Enforces: One morning and one evening entry per cow per date maximum.*

---

## 5. Table: `supply_buyer`
Profiles the primary wholesale dairy or cooperative collecting the farm's milk.

| Column Name | Data Type | Nullable | Default | Constraints / References | Description |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `id` | `BIGSERIAL` | No | Auto | Primary Key | Unique buyer identifier |
| `name` | `VARCHAR(200)` | No | — | Unique | Buyer or cooperative name |
| `contact_person`| `VARCHAR(150)` | Yes | `''` | — | Dispatch/accounts contact name |
| `phone` | `VARCHAR(30)` | Yes | `''` | — | Telephone number |
| `email` | `VARCHAR(254)` | Yes | `''` | — | Contact email |
| `address` | `TEXT` | Yes | `''` | — | Collection center / depot address |
| `is_active` | `BOOLEAN` | No | `TRUE` | — | Active commercial relationship |
| `created_at` | `TIMESTAMPTZ` | No | `NOW()` | — | Account creation timestamp |
| `user_id` | `BIGINT` | Yes | NULL | One-to-one FK $\rightarrow$ `accounts_user(id)` ON DELETE SET NULL | Buyer portal login linked by an administrator (Phase 3.5) |

---

## 6. Table: `supply_milkrate`
Stores effective pricing per litre across historical periods.

| Column Name | Data Type | Nullable | Default | Constraints / References | Description |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `id` | `BIGSERIAL` | No | Auto | Primary Key | Rate record identifier |
| `rate_per_litre`| `NUMERIC(7, 2)` | No | — | `CHECK(rate_per_litre > 0.00)` | Agreed price per litre (₹ / $) |
| `effective_from`| `DATE` | No | — | Index | Starting date for this rate |
| `effective_to` | `DATE` | Yes | `NULL` | — | Ending date (`NULL` = active rate) |
| `notes` | `VARCHAR(255)` | Yes | `''` | — | Agreement or contract notes |
| `created_at` | `TIMESTAMPTZ` | No | `NOW()` | — | Creation timestamp |

---

## 7. Table: `supply_supplyrecord`
Stores actual milk handed over to the wholesale buyer.

| Column Name | Data Type | Nullable | Default | Constraints / References | Description |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `id` | `BIGSERIAL` | No | Auto | Primary Key | Supply record identifier |
| `buyer_id` | `BIGINT` | No | — | FK $\rightarrow$ `supply_buyer(id)` ON DELETE PROTECT | Buyer receiving the supply |
| `rate_id` | `BIGINT` | Yes | `NULL` | FK $\rightarrow$ `supply_milkrate(id)` | Reference to pricing rule |
| `supply_date` | `DATE` | No | — | Index | Date of dispatch |
| `session` | `VARCHAR(15)` | No | `'FULL_DAY'` | `'MORNING'`, `'EVENING'`, `'FULL_DAY'` | Collection session |
| `quantity_litres`| `NUMERIC(6, 2)`| No | — | `CHECK(quantity_litres >= 0.00)` | Litres handed over to buyer |
| `rate_per_litre_applied`| `NUMERIC(7, 2)`| No | — | Frozen rate at dispatch | Rate locked in at record creation |
| `total_amount` | `NUMERIC(10, 2)`| No | — | `quantity_litres * rate_applied` | Value of milk supplied |
| `notes` | `TEXT` | Yes | `''` | — | Receipt or tanker reference |
| `created_at` | `TIMESTAMPTZ` | No | `NOW()` | — | Creation timestamp |

---

## 8. Table: `finance_payment`
Stores payments received from wholesale buyer.

| Column Name | Data Type | Nullable | Default | Constraints / References | Description |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `id` | `BIGSERIAL` | No | Auto | Primary Key | Payment transaction identifier |
| `buyer_id` | `BIGINT` | No | — | FK $\rightarrow$ `supply_buyer(id)` ON DELETE PROTECT | Remitting buyer |
| `payment_date` | `DATE` | No | — | Index | Date payment cleared |
| `amount` | `NUMERIC(10, 2)`| No | — | `CHECK(amount > 0.00)` | Monetary sum received |
| `method` | `VARCHAR(20)` | No | `'BANK_TRANSFER'` | `'CASH'`, `'UPI'`, `'BANK_TRANSFER'`, `'CHEQUE'` | Payment channel |
| `reference_no` | `VARCHAR(100)` | Yes | `''` | — | Transaction or cheque reference |
| `notes` | `TEXT` | Yes | `''` | — | Ledger notes |
| `created_at` | `TIMESTAMPTZ` | No | `NOW()` | — | Creation timestamp |

---

## 9. Table: `finance_farmexpense`
Tracks recurring farm operational costs (feed, veterinary, medicine).

| Column Name | Data Type | Nullable | Default | Constraints / References | Description |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `id` | `BIGSERIAL` | No | Auto | Primary Key | Expense record identifier |
| `expense_date` | `DATE` | No | — | Index | Date incurred |
| `category` | `VARCHAR(30)` | No | `'FEED'` | `'FEED'`, `'VETERINARY'`, `'MEDICINE'`, `'EQUIPMENT'`, `'LABOR'`, `'OTHER'` | Expense classification |
| `amount` | `NUMERIC(10, 2)`| No | — | `CHECK(amount > 0.00)` | Cost incurred |
| `description` | `VARCHAR(255)` | No | — | — | Details of purchase |
| `entered_by_id`| `BIGINT` | Yes | `NULL` | FK $\rightarrow$ `accounts_user(id)` | Recording staff member |
| `created_at` | `TIMESTAMPTZ` | No | `NOW()` | — | Creation timestamp |

---

## 10. Table: `audit_auditlog`
Immutable historical log of all critical record creations, updates, and deletes.

| Column Name | Data Type | Nullable | Default | Constraints / References | Description |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `id` | `BIGSERIAL` | No | Auto | Primary Key | Audit log identifier |
| `user_id` | `BIGINT` | Yes | `NULL` | FK $\rightarrow$ `accounts_user(id)` ON DELETE SET NULL | Acting user |
| `entity_name` | `VARCHAR(50)` | No | — | Index | Affected entity (e.g. `'MilkRecord'`) |
| `record_id` | `VARCHAR(50)` | No | — | Index | Primary key of modified record |
| `action` | `VARCHAR(20)` | No | — | `'CREATE'`, `'UPDATE'`, `'DELETE'`, `'STATUS_CHANGE'` | Operation performed |
| `change_summary`| `JSONB` | No | `'{}'` | — | Previous vs new values diff |
| `ip_address` | `INET` / `VARCHAR(45)` | Yes | `NULL` | — | Client IP address |
| `timestamp` | `TIMESTAMPTZ` | No | `NOW()` | Index | Exact timestamp of event |

## Phase 2 additions: integrity rules

**Session locking.** A `production_milkcollection` row with `status = 'LOCKED'` freezes every milk record, the whole-herd total and the session row itself for that date and session. Changes return HTTP 403. `POST /api/production/collections/{id}/lock/` (recorder or admin) locks; `POST .../unlock/` (admin only, `reason` of 5+ characters required) re-opens it as `COMPLETED`. Both write an `audit_auditlog` row with action `STATUS_CHANGE`. `status` can no longer be written through the normal create/update endpoints.

**Audit before/after.** Updates to payments, supply records, milk rates, buyers, expenses and milk collections write an `UPDATE` row whose `change_summary` is `{"label": ..., "changes": {field: {"old": ..., "new": ...}}}`. No row is written when nothing changed.

**Validation rules.**
- Payment and supply dates cannot be in the future.
- A single payment cannot exceed `DAIRYTRACK_MAX_PAYMENT_AMOUNT` (default 5,000,000.00).
- Rate periods cannot overlap and `effective_to` cannot be before `effective_from`. Creating a new open-ended rate that starts after the current open-ended rate closes the old one the day before (audited as `AUTO_CLOSED_BY_NEW_RATE`).

**Frozen dispatch rate.** `supply_supplyrecord.rate_per_litre_applied` and `total_amount` never change when a rate is added or edited. The API exposes `rate_per_litre_current` and `rate_changed_since` so a difference is visible. Only an admin can re-price, with `POST /api/supply/records/recalculate/` (`date_from`, `date_to`, optional `buyer`; preview by default, `dry_run=false` plus `reason` to apply). Each changed row writes an audit entry tagged `ADMIN_RECALCULATION`.

**Database check constraints.** `quantity_litres >= 0` (milk records, supply), `measured_total_litres` null or `>= 0`, `rate_per_litre > 0`, `rate_per_litre_applied > 0`, `total_amount >= 0`, payment and expense `amount > 0`, product `unit_price > 0` and `stock_quantity >= 0`, sale `quantity > 0`, `unit_price > 0`, `total_amount >= 0`, and rate `effective_to >= effective_from`.

**Data-quality command.** `python manage.py check_data_quality [--json] [--limit N] [--strict]` is read-only and lists orphaned or inconsistent rows. Run it before migrating an existing database, because a row that breaks a new constraint makes the migration fail.
