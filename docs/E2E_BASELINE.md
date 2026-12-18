# Responsive e2e baseline (Phase 1)

Recorded 2026-12-18, before any Phase 2-4 layout fixes.

## How to run

```powershell
cd frontend
npm ci
npx playwright install chromium webkit firefox
npx playwright test                         # all 10 device projects
npx playwright test --project=iphone-se-320 # one device
npx playwright test e2e/modals.spec.ts      # one spec
```

Screenshots land in `frontend/e2e/screenshots/<device>/`. If only Chromium is
installed, set `E2E_CHROMIUM_ONLY=1` (every device then runs on Chromium with
the same screen size and touch settings).

## What is covered

- 13 pages x light and dark theme x 10 devices, with realistic data (long names and notes, 20-40 rows, large amounts).
- The same 13 pages with no data.
- Page-level sideways scroll, plus any visible element sticking out past the screen edge.
- 6 form dialogs: fits on screen, no sideways scroll, no field narrower than 110px, Save button reachable, page scroll restored on close.
- Navigation: every new page reachable from the menu, bottom bar shows below 1024px, drawer locks and releases scroll.

Devices: iPhone SE 320, small Android 360, iPhone 14 390, Pixel 7 412, landscape phone 844x390,
iPad portrait 768, iPad landscape 1024, laptop 1280, desktop 1440, Firefox 1280.

## Baseline result (Chromium engine, all 10 device sizes)

| Check | Result |
|---|---|
| Page-level sideways scroll, all pages, all devices, both themes | Clean |
| Elements sticking out past the screen edge | Clean |
| Empty-data pages | Clean |
| Navigation and drawer scroll lock | Clean |
| Form dialogs at 320 / 360 / 390 px | **Fails: Store > Record Sale** (see below) |
| `e2e/herd-totals.spec.ts` (existing test) | **Fails on every device** (see below) |

### Real finding: Record Sale dialog is cramped on phones
`StorePage.tsx` line ~602 uses `grid-cols-3` for Date, Quantity and Unit price.
Each field is 85px wide at 320px, 98px at 360px and 108px at 390px (target: 110px or more).
Fix is task 2.1 in the plan: `grid-cols-1 sm:grid-cols-3`.

All other form dialogs (two-column grids) measure about 134px per field at 320px and pass.

### Existing test already broken: herd-totals
`e2e/herd-totals.spec.ts` expects both Morning and Evening fields at once.
The Milk Entry page now shows only the selected session, and picks it by time of day
(Morning before 14:00, Evening after). The test therefore passes or fails depending on the clock.
It needs updating to click the session buttons first. Not changed in Phase 1.

## Not yet verified
- WebKit (Safari) and Firefox engines were not run here (browser download not possible in the build sandbox). The CI job installs both and will run them.
- Real devices (Phase 4).
