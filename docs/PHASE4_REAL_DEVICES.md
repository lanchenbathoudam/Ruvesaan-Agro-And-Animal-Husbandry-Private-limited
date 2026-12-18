# Phase 4 - Real devices and browser engines

Status: 4.1 and 4.2 done in code. The WebKit (Safari) and Firefox runs and the
physical-device pass still have to be done on a machine with those browsers
(the build sandbox cannot download them). CI already installs both.

## 4.1 Browser support floor and old-browser safety net

The styling engine (Tailwind v4) uses `color-mix()`, `@property` and cascade
layers. These need:

| Browser | Minimum |
|---|---|
| Safari / iOS Safari | 16.4 |
| Chrome / Android Chrome | 111 |
| Firefox | 128 |

Changes:
- `vite.config.ts`: build target set to the same floor (`chrome111`, `safari16`, `firefox128`).
- `index.html`: a small inline check shows a plain "your browser is out of date" banner
  when `color-mix()` or CSS variables are unsupported, instead of a silently broken layout.
- `index.html`: favicon pointed at `/icon-192.png`. It referenced `/vite.svg`, which does not exist (404 on every load).

Already in place from earlier phases (audited, no change needed): `viewport-fit=cover`,
safe-area insets on the drawer and bottom bar, `100dvh` with fallback, `-webkit-backdrop-filter`,
16px inputs on touch devices (no iOS focus zoom), 44px tap targets, `prefers-reduced-motion`,
visual-viewport chat sizing for the on-screen keyboard.

## 4.2 Load weight on slow phone connections

SRS 5.2 asks for Vite code splitting. It was not met: one 1,187 kB JS file (329 kB gzip) on every first load.

| | Before | After |
|---|---|---|
| First-load JS (gzip) | 329 kB | about 130 kB (`index` 102 + `vendor` 28) |
| Charts (recharts) | in the first load | own chunk, loaded only on pages with charts |
| Pages | one bundle | one chunk each (5-24 kB), loaded on open |

Changes: all pages are `React.lazy` in `src/App.tsx` with a "Loading..." fallback shown inside
the layout (menu stays usable); `manualChunks` splits `vendor` and `charts`.

## 4.3 Weak or lost connection

- `OfflineBanner` (in the layout, under the top bar): amber notice when the phone goes offline.
- `PageErrorBoundary` around the lazy pages: if a page file fails to load (weak signal, or a tab left open
  across a new release), the user sees "This page could not load" with a Reload button instead of a blank
  screen. This closes a gap introduced by the 4.2 code splitting.
- `extractApiError`: "Network Error" and "timeout of 15000ms exceeded" now read as plain sentences.
- Two new unit tests for those messages (8 unit tests total).

Not done (candidate for later): saving milk entries while offline and syncing when the signal returns
(needs a service worker and a local queue).

## Still to do on real hardware (cannot be done in the sandbox)

Run `npx playwright install chromium webkit firefox` then `npx playwright test`, then check by hand:

- [ ] iPhone Safari: Milk Entry number keypad opens, no zoom on focus, Save button not hidden by the keyboard.
- [ ] iPhone Safari: bottom bar and drawer clear the home indicator; landscape clears the notch.
- [ ] iPhone "Add to Home Screen": status bar does not cover the top bar.
- [ ] Android Chrome (low-end phone): scrolling stays smooth with glass blur on Dashboard and Records.
- [ ] Android Chrome: install prompt works, icons look right (maskable).
- [ ] iPad portrait and landscape: tablet column hiding and drawer behave.
- [ ] Firefox desktop: date/time inputs look the same as Chrome.
- [ ] Switch on airplane mode: the amber banner appears and goes away when you reconnect.
- [ ] Throttle to "Slow 4G" in DevTools: Dashboard is usable in a few seconds.
