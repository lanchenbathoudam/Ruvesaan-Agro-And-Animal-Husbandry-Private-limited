# Software Requirements Specification (SRS)
## DAIRYTRACK: Dairy Farm Production & Management System

**Version:** 1.1.0 (December 2026)  
**Target:** Family-operated dairy farm (~15 cows, twice-daily collection, one wholesale buyer)  
**Baseline Date:** November 2026

---

## 1. Introduction

### 1.1 Purpose
This document provides the definitive specification of functional and non-functional requirements for **DairyTrack**, a digitized management system for family-run dairy farms. It serves as the baseline for implementation, testing, and deployment.

### 1.2 Scope
- **In Scope:**
  - Cow registry (permanent IDs, display labels, breeds, statuses: Active, Dry, Sick, Inactive).
  - Daily twice-daily milking session capture (Morning and Evening) with cow-level yields in litres.
  - Automatic calculation of session totals and daily farm production.
  - Historical data retrieval by date, date range, cow, month, year, and session.
  - Wholesale buyer profile and supply reconciliation (tracking milk handed over to buyer vs. milk produced).
  - Milk rate management with effective date ranges.
  - Buyer payments ledger, partial payment tracking, and outstanding balance calculation.
  - Production trend analytics and cow-performance reporting.
  - Role-based access control (Admin, Recorder, Viewer, Buyer) and audit trail.
  - Buyer portal, public registration, user management and password recovery.
  - Farm Store (products and sales), expenses, expected income and a read-only AI assistant.
  - Herd health, breeding and feed stock records, and milk quality (fat, SNF) capture.
- **Out of Scope (MVP):**
  - Online ordering or payment by the public (the public sees a catalogue only).
  - Automated retail billing.
  - Hardware IoT sensor integration (manual entry optimized for mobile barn use).
  - Tracking of dairy processing or manufacturing (finished products can be listed and sold).

---

## 2. Overall Description

### 2.1 User Roles & Personas

| Role | Responsibilities |
| :--- | :--- |
| **Administrator (Farm Owner)** | Everything staff can do, plus users, milk rates, session unlock, supply recalculation, portal links and the audit log. |
| **Recorder (Milking Hand / Family Member)** | Records milk, cows, health, supply, payments, expenses and store sales. No age limit on edits; locked sessions cannot be changed. |
| **Viewer (Accountant / Family Viewer)** | Staff viewers read farm data and export reports. Publicly registered viewers see only the product catalogue. |
| **Buyer** | Read-only view of their own supplies, payments and balance once linked by an administrator. |

The full matrix is in [ROLE_PERMISSIONS.md](ROLE_PERMISSIONS.md).

### 2.2 Operational Assumptions
1. **Cow Herd:** Approximately 15 cows on the farm. System must remain configurable to support 1 to 100+ cows.
2. **Measurement Unit:** Metric Litres (`L`), stored with exact 2-decimal precision (e.g. `12.50 L`).
3. **Sessions:** Exactly two collection sessions per calendar day: **Morning (`MORNING`)** and **Evening (`EVENING`)**.
4. **Wholesale Model:** Milk is normally collected by one wholesale partner (e.g. cooperative or private dairy), though several buyers can be recorded. Payment is based on agreed rate per litre with periodic reconciliations.

---

## 3. Core Business Rules

1. **Uniqueness Constraint:** A cow can have at most **one** record for Morning session and **one** record for Evening session per calendar date. Duplicate entries are rejected at the database level.
2. **Missing Record $\neq$ Zero Yield:** If a cow was not recorded in a session, it is marked as `MISSING` rather than `0.00 L`, alerting the recorder of missed data.
3. **Producing Status Gating:** The entry screen lists only `ACTIVE` cows. Batch entry rejects `INACTIVE` cows. *Gap: there is no confirmation or special audit event for dry or sick cows.*
4. **Decoupled Entities:**
   $$\text{Daily Production} = \sum \text{Morning Yields} + \sum \text{Evening Yields}$$
   $$\text{Supplied Volume} \neq \text{Produced Volume}$$
   Difference accounts for home consumption, calves, or spillages.
5. **Rate Preservation:** Each supply entry captures the exact rate per litre in effect on that date. Rate changes do not alter past records; only an audited administrator recalculation does.
6. **Outstanding Balance:**
   $$\text{Balance Due} = \sum (\text{Supplied Litres} \times \text{Applied Rate}) - \sum \text{Payments Received}$$
7. **Auditability:** Edits and deletions should create an `AuditLog` entry with who, when, and old and new values. *Gaps: see 6.2.*
8. **Session Lock:** A locked session cannot be changed through the API until an administrator unlocks it with a reason.
9. **Rate Required:** Supply cannot be logged while no milk rate exists. *Gap: if rates exist but none covers the date, the newest rate is applied without warning.*

---

## 4. Functional Requirements

### 4.1 Cow Management (Module: `COW`)
- `COW-01`: Register new cow with required permanent ID (`cow_code`), display name/tag, breed, acquisition/birth date, and initial status. *[Done]*
- `COW-02`: Update cow status (`ACTIVE`, `DRY`, `SICK`, `INACTIVE`) with status change timestamp and optional notes. *[Partial: no dedicated status-change timestamp or status note]*
- `COW-03`: View cow detail profile with lifetime production totals, 30-day average yield, and lactation curve. *[Partial: yield history and 7-day average; no lifetime total, 30-day average or lactation curve]*
- `COW-04`: Archive inactive or sold cows without destroying historical milking records. *[Done]*

### 4.2 Milk Production & Entry (Module: `PROD`)
- `PROD-01`: Mobile-first barn entry screen selecting calendar date and session (`MORNING` / `EVENING`). *[Done]*
- `PROD-02`: Render all active milking cows in a clean list with numerical input fields formatted for touch keyboards. *[Done]*
- `PROD-03`: Dynamic client-side calculation of session total litres as quantities are typed. *[Done]*
- `PROD-04`: Validation checks preventing negative values and highlighting abnormal entries (warning above 20 L per session, maximum 45 L; both configurable). *[Done]*
- `PROD-05`: Bulk submission wrapped in a database transaction. *[Done]*
- `PROD-06`: Missing cow indicator alerting recorder if any active cow was omitted before submission. *[Done]*

### 4.3 Historical Retrieval & Corrections (Module: `REC`)
- `REC-01`: Search and filter records by date range, specific cow, and session. *[Done]*
- `REC-02`: Paginated table view displaying cow, date, session, quantity, recorded timestamp, and entered by. *[Done]*
- `REC-03`: Authorized inline edits for corrections, automatically creating an audit log with change rationale. *[Done: the reason is saved in the record’s notes field]*
- `REC-04`: Export filtered view to CSV format. *[Done]*

### 4.4 Wholesale Supply & Reconciliation (Module: `SUPPLY`)
- `SUPPLY-01`: Record daily milk supplied to wholesale buyer (date, session, volume in litres). *[Done]*
- `SUPPLY-02`: Automatically associate currently effective `MilkRate` and compute line item total value. *[Done]*
- `SUPPLY-03`: Supply vs. Production reconciliation view displaying total produced, total supplied, and variance (farm consumption / calf feeding). *[Done]*
- `SUPPLY-04`: Buyer statement generation showing date, supplied litres, rate, value, payments received, and running balance. *[Partial: totals and balance exist; no statement with a running balance]*

### 4.5 Financials & Payments (Module: `FIN`)
- `FIN-01`: Log buyer payments with payment date, amount, payment method (Cash, UPI, Bank Transfer, Cheque), and reference ID. *[Done]*
- `FIN-02`: Support partial payments, advances, and full settlements. *[Done]*
- `FIN-03`: Real-time calculation of total billings, total payments, and outstanding receivable balance. *[Done]*
- `FIN-04`: Record discretionary farm expenses (feed, veterinary, medicine, utilities) for net profit insights. *[Done]*

### 4.6 Analytics & Reports (Module: `ANALYTICS`)
- `REP-01`: Production dashboard charts: daily production bar/area chart, morning vs. evening comparison. *[Done]*
- `REP-02`: Top/bottom performing cows over selected 7-day, 30-day, and custom periods. *[Done]*
- `REP-03`: Period-over-period percentage change (current week vs. prior week). *[Done]*
- `REP-04`: Summary report views ready for print and export. *[Done]*

### 4.7 Accounts and Buyer Portal (Module: `AUTH`)
- `AUTH-01`: Administrators list, create, edit, re-role, activate and deactivate users. *[Done]*
- `AUTH-02`: Public registration as Viewer or Buyer, with terms acceptance and email verification. *[Done]*
- `AUTH-03`: Password change and emailed reset link that revoke other sessions. *[Done]*
- `AUTH-04`: Buyer portal showing only the linked buyer’s data. *[Done]*

### 4.8 Farm Store and Assistant (Modules: `STORE`, `AI`)
- `STORE-01`: Maintain products, stock and sales; selling a listed cow marks it inactive. *[Done]*
- `STORE-02`: Signed-in public accounts browse a catalogue without prices, stock or livestock. *[Done]*
- `AI-01`: Read-only assistant with per-user rate limit and daily token cap; expense parsing and insights. *[Done]*

### 4.9 Herd Health, Breeding, Feed and Quality
- `HEALTH-01`: Record vaccinations, treatments, vet visits and withdrawal dates. *[Partial: API only; withdrawal cows are not flagged in milk entry or blocked from supply]*
- `BREED-01`: Record service, calving and dry-off dates and list those due within 60 days. *[Partial: API only; not on the dashboard]*
- `FEED-01`: Track feed stock and reorder level; report feed cost per litre. *[Partial: API only; cost uses all-time FEED expenses over all-time milk; stock is not linked to expenses]*
- `QUAL-01`: Record fat and SNF per supply. *[Partial: API only; quality does not affect price]*

### 4.10 Offline Entry and Alerts
- `OFF-01`: Queue milk entries offline and sync on reconnect. *[Not working: the queue module and service worker exist but the app never uses or registers them; only an offline banner is shown]*
- `ALERT-01`: Email administrators the active cows with missing entries. *[Partial: `send_missing_entry_alerts` command exists; nothing schedules it]*

---

## 5. Non-Functional Requirements

### 5.1 Usability & Responsive UI
- Must use the **Aero-Ground** optical glassmorphism design system with high-contrast text rendering.
- Must support both **Light Mode** (daytime barn visibility) and **Dark Mode** (early morning / night milking).
- Touch target sizes on mobile milk entry must be at least $44 \times 44 \text{ px}$ with clear numeric inputs.
- Keyboard navigation and reduced-motion media query support (`prefers-reduced-motion`).

### 5.2 Performance & Reliability
- Fast page load: bundle size optimized via Vite code splitting.
- Database queries for daily totals and summaries must execute in $< 50 \text{ ms}$ for historical datasets up to 10 years.
- Milking entry submissions must be atomic (`transaction.atomic`).

### 5.3 Data Integrity & Security
- Exact precision: Python `Decimal` / PostgreSQL `NUMERIC(6, 2)` for volumes and `NUMERIC(10, 2)` for monetary values. Floating-point types (`float`) are prohibited.
- Role-based authorization enforced server-side on every API endpoint.
- JWT in HttpOnly, SameSite=Lax cookies (15-minute access, 7-day rotating refresh), CSRF protection, and parameterized queries.
- Login throttling and lockout (5 failures per username and IP, 15-minute cool-off); one-time codes for the Django admin.

### 5.4 Operations
- PostgreSQL in Docker behind Caddy with automatic TLS; `/health/` endpoint; scripted off-site backup and restore test (see [DEPLOY.md](DEPLOY.md)).

The targets in 5.1 and 5.2 are requirements; this documentation update did not measure them.

---

## 6. Implementation Status and Known Gaps

### 6.1 Reading the markers
*Done*, *Partial* and *Not working* describe the code as of this version, checked by reading it, not by user acceptance testing.

### 6.2 Audit and validation gaps
- Health events are audited on creation only; breeding events and feed items are not audited at all.
- Batch milk entry overwrites existing records for that session and logs only the session total, not old and new values per cow.
- Single milk-record create and edit do not reject future dates or inactive cows (batch entry does).
