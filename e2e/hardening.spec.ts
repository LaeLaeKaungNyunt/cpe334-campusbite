import { expect, test } from '@playwright/test';

function holdResponse() {
  let release!: () => void;
  const ready = new Promise<void>((resolve) => { release = resolve; });
  return { ready, release };
}

test('S3-F10-T09 public menu distinguishes loading, a failed request, and an empty catalog after retry', async ({ page }) => {
  const response = holdResponse();
  let attempts = 0;
  await page.route('**/api/v1/menu-items', async (route) => {
    if (++attempts === 1) {
      await response.ready;
      await route.fulfill({ status: 503, json: { error: { code: 'UNAVAILABLE', message: 'Service unavailable' } } });
    } else {
      await route.fulfill({ json: { data: [] } });
    }
  });

  try {
    await page.goto('/menu');
    await expect(page.getByRole('status')).toHaveText('Loading menu…');
    await expect(page.getByText('There are no menu items available right now.', { exact: false })).toHaveCount(0);
  } finally {
    response.release();
  }

  await expect(page.getByRole('alert')).toContainText('We couldn’t load the menu');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('status')).toContainText('There are no menu items available right now.');
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(attempts).toBe(2);
});

test('S3-F10-T09 sign-in handles blank input, a slow rejected login, and a network failure', async ({ page }) => {
  const response = holdResponse();
  let submissions = 0;
  await page.route('**/api/v1/auth/login', async (route) => {
    if (++submissions === 1) {
      await response.ready;
      await route.continue();
    } else {
      await route.abort('failed');
    }
  });

  await page.goto('/login');
  const form = page.locator('form');
  const button = form.getByRole('button', { name: 'Sign In', exact: true });
  await button.click();
  await expect(form.locator('#login-email:invalid')).toBeVisible();
  expect(submissions).toBe(0);

  await form.getByLabel('Email Address').fill('unknown-f10-user@campusbite.test');
  await form.getByLabel('Password').fill('unused-test-value');
  try {
    await button.click();
    await expect.poll(() => submissions).toBe(1);
    await expect(form.getByRole('button', { name: 'Signing In...' })).toBeDisabled();
  } finally {
    response.release();
  }

  await expect(page.getByText('Invalid email or password', { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
  await expect(button).toBeEnabled();

  await button.click();
  await expect(page.getByText('Failed to connect to authentication server.')).toBeVisible();
  await expect(button).toBeEnabled();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('button', { name: 'Sign Out' })).toHaveCount(0);
});

test('S3-F10-T09 menu administration distinguishes loading, a network failure, and an empty catalog after retry', async ({ page }) => {
  const response = holdResponse();
  let attempts = 0;
  await page.route('**/api/v1/operator/menu-items', async (route) => {
    if (++attempts === 1) {
      await response.ready;
      await route.abort('failed');
    } else {
      await route.fulfill({ json: { data: [] } });
    }
  });

  try {
    await page.goto('/operator/menu');
    await expect(page.getByRole('status')).toHaveText('Loading menu items…');
    await expect(page.getByRole('form', { name: 'Create item' })).toHaveCount(0);
  } finally {
    response.release();
  }

  await expect(page.getByRole('alert')).toContainText('Unable to reach the server.');
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByText('No menu items yet.')).toBeVisible();
  await expect(page.getByRole('form', { name: 'Create item' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(attempts).toBe(2);
});
