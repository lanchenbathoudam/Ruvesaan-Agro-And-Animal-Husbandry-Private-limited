# Phase 0 Baseline Report

- **Repository Commit:** `4b2481e` (tagged `baseline`)
- **Branch:** `hardening`
- **Recorded:** December 15, 2026

## Backend Baseline

- `python manage.py check`: **Passed** (0 issues, 0 silenced).
- `python manage.py test tests -v 2`: **36 / 36 tests passed** in 134.554s.
  - `tests/test_phase3_db_integrity.py` — 8 passed
  - `tests/test_phase4_api.py` — 13 passed
  - `tests/test_phase6_operations.py` — 5 passed
  - `tests/test_phase7_analytics_reports.py` — 2 passed
  - `tests/test_session_total.py` — 5 passed
  - `tests/test_supply_edit.py` — 3 passed
- Dependencies in `backend/requirements.txt` were unpinned (`>=`). Pinned in Phase 0, and `djangorestframework` was bumped from `3.17.1` to `3.18.3` after `pip-audit` flagged 5 CVEs fixed in `>=3.18.2`.

## Frontend Baseline

- `npm run build` (`tsc && vite build`): **Passed** (2798 modules transformed, 0 errors; main bundle 1,107.78 kB / 311.65 kB gzipped).
- `npm audit`: **0 vulnerabilities** at baseline.
- Missing scripts at baseline: `lint`, `test`, `typecheck`.
- `frontend/src/services/mockData.ts` was unused in production code (only referenced by a comment in `frontend/e2e/responsive.spec.ts`).
