import 'dotenv/config';
import { defineConfig } from '@playwright/test';

const testDbUrl = process.env.DATABASE_URL_TEST;
if (!testDbUrl) {
  throw new Error('FATAL: DATABASE_URL_TEST is required to run Playwright E2E tests.');
}

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  timeout: 45000,
  use: {
    baseURL: 'http://localhost:3001',
    headless: true,
  },
  webServer: {
    command: 'npx next dev -p 3001',
    url: 'http://localhost:3001/login',
    reuseExistingServer: false,
    timeout: 60000,
    env: {
      ...process.env,
      DATABASE_URL: testDbUrl,
    },
  },
});
