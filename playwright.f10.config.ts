import { defineConfig } from '@playwright/test';
import browserConfig from './playwright.f05.config';

export default defineConfig({
  ...browserConfig,
  testMatch: 'hardening.spec.ts',
  outputDir: '.cache/playwright/f10',
});
