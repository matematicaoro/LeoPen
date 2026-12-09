import {defineConfig} from '@playwright/test';

const port = 4173;

// Prima di lanciare i test serve la build: `npm run test:e2e` la esegue da solo.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  expect: {timeout: 15_000},
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', {open: 'never'}]] : 'list',
  use: {
    baseURL: `http://localhost:${port}/LeoPen/`,
    viewport: {width: 1280, height: 800},
    trace: 'retain-on-failure',
    launchOptions: {
      // Permette di usare un Chromium già installato (es. PW_CHROMIUM_PATH=/usr/bin/chromium).
      executablePath: process.env.PW_CHROMIUM_PATH || undefined,
    },
  },
  webServer: {
    command: `npx vite preview --port ${port} --strictPort`,
    url: `http://localhost:${port}/LeoPen/`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
