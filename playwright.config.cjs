const { defineConfig, devices } = require('@playwright/test');
module.exports = defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
  timeout: 60000,
  expect: { timeout: 10000 },
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    serviceWorkers: 'block',
    // Remove CSS/transition instability from real-browser interaction tests.
    animations: 'disabled',
    storageState: {
      cookies: [],
      origins: [{ origin: 'http://127.0.0.1:4173', localStorage: [{ name: 'hesabyar_industry_profile_v1', value: JSON.stringify({ version: 1, profile: 'general', updatedAt: 'playwright-bootstrap' }) }] }]
    }
  },
  projects: [
    // Run functional flows once on desktop; the dedicated responsive scenario
    // below owns the mobile viewport checks and avoids duplicating slow vault
    // setup / encrypted-storage work for every finance test.
    {
      name: 'chromium-desktop',
      grepInvert: /mobile layout:/i,
      use: { ...devices['Desktop Chrome'] }
    },
    {
      name: 'chromium-mobile',
      grep: /mobile layout:/i,
      use: { ...devices['iPhone 13'], browserName: 'chromium' }
    }
  ],
  webServer: {
    command: 'node tests/server.cjs',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 15000
  }
});
