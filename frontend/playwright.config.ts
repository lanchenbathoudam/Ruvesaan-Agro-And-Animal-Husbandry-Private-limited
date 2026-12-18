import { defineConfig, devices } from '@playwright/test'

// Real device sizes. WebKit stands in for iPhone/iPad Safari, Chromium for
// Android Chrome and desktop, Firefox for desktop Firefox.
// Set E2E_CHROMIUM_ONLY=1 on a machine where only Chromium is installed:
// every project then runs on Chromium with the same screen size and touch settings.
const only = process.env.E2E_CHROMIUM_ONLY === '1'
const onEngine = (d: (typeof devices)[string], engine: 'webkit' | 'firefox' | 'chromium') =>
  ({ ...d, defaultBrowserType: only ? 'chromium' : engine }) as (typeof devices)[string]

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000, // full-page screenshots of glass/blur pages are slow on small CI machines
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    // Optional: set CHROME_PATH to use a pre-installed Chromium instead of `npx playwright install`
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
  },
  projects: [
    { name: 'iphone-se-320', use: onEngine(devices['iPhone SE'], 'webkit') },
    { name: 'android-small-360', use: { ...devices['Pixel 5'], viewport: { width: 360, height: 640 } } },
    { name: 'iphone-14-390', use: onEngine(devices['iPhone 14'], 'webkit') },
    { name: 'pixel-7-412', use: devices['Pixel 7'] },
    { name: 'phone-landscape-844', use: { ...devices['Pixel 7'], viewport: { width: 844, height: 390 } } },
    { name: 'ipad-portrait-768', use: onEngine(devices['iPad (gen 7)'], 'webkit') },
    { name: 'ipad-landscape-1024', use: onEngine(devices['iPad (gen 7) landscape'], 'webkit') },
    { name: 'laptop-1280', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'desktop-1440', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'firefox-1280', use: onEngine({ ...devices['Desktop Firefox'], viewport: { width: 1280, height: 800 } }, 'firefox') },
  ],
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
    timeout: 180_000,
  },
})
