import { defineConfig, devices } from '@playwright/test';

const PORT = 4310;

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.e2e.ts',
  outputDir: '../../../test-results/baby-guide',
  reporter: [['list'], ['html', { open: 'never', outputFolder: '../../../playwright-report/baby-guide' }]],
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: 0,
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Video needs Playwright's own ffmpeg, which `playwright install chromium`
    // downloads in CI. Locally it is off so no browser tooling is downloaded;
    // the video evidence comes from the CI workflow artifact.
    video: process.env['CI'] ? 'on' : 'off',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'mobile',
      use: {
        ...devices['Pixel 7'],
        // Locally use the installed Chrome; CI installs Chromium.
        channel: process.env['CI'] ? undefined : 'chrome',
      },
    },
  ],
  webServer: {
    command: `npx ng serve baby-guide --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env['CI'],
    timeout: 180_000,
  },
});
