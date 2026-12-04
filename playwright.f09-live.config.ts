import { defineConfig } from '@playwright/test';
import browserConfig from './playwright.f05.config';

export default defineConfig({
  ...browserConfig,
  testMatch: 'orderSearchLive.spec.ts',
  outputDir: '.cache/playwright/f09-live',
  use: { ...browserConfig.use, channel: process.env.PLAYWRIGHT_CHANNEL },
});
