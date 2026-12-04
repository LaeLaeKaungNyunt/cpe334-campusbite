import { expect, test } from '@playwright/test';

const ordersPath = '/api/v1/orders';
const pending = {
  id: 'a1000000-0000-4000-8000-000000000000',
  status: 'PENDING',
  paymentStatus: 'UNPAID',
  totalSatang: 6500,
  createdAt: '2026-11-26T10:00:00.000Z',
  estimatedReadyAt: null,
  items: [],
};
const accepted = { ...pending, id: 'b2000000-0000-4000-8000-000000000000', status: 'ACCEPTED' };

test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/auth/me', (route) => route.fulfill({
    json: { data: { id: 'customer', email: 'customer@campusbite.test', role: 'CUSTOMER' } },
  }));
});

test('applies both filters, shows validation and server errors, and clears the search', async ({ page }) => {
  await page.route((url) => url.pathname === ordersPath, async (route, request) => {
    const { searchParams } = new URL(request.url());
    if (searchParams.get('status') === 'READY') {
      await route.fulfill({ status: 500, json: { error: { message: 'An unexpected internal server error occurred' } } });
      return;
    }
    const data = [pending, accepted].filter((order) =>
      (!searchParams.has('status') || order.status === searchParams.get('status')) &&
      (!searchParams.has('orderId') || order.id === searchParams.get('orderId')?.toLowerCase()),
    );
    await route.fulfill({ json: { data } });
  });

  await page.goto('/orders');
  const status = page.getByRole('combobox', { name: 'Status' });
  const orderId = page.getByLabel('Full order ID');
  const apply = page.getByRole('button', { name: 'Apply' });
  const rows = page.getByRole('listitem');
  await expect(rows).toHaveCount(2);
  await orderId.fill(pending.id.slice(0, 8));
  await apply.click();
  await expect(page.getByRole('alert')).toContainText('Enter the full order ID');
  await expect(rows).toHaveCount(2);

  await orderId.fill(pending.id.toUpperCase());
  await status.selectOption('PENDING');
  await apply.click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first().getByRole('link')).toHaveAttribute('href', `/orders/${pending.id}`);

  await status.selectOption('ACCEPTED');
  await apply.click();
  await expect(page.getByRole('status')).toHaveText('No orders match your filters.');

  await status.selectOption('READY');
  await apply.click();
  await expect(page.getByRole('alert')).toHaveText('An unexpected internal server error occurred');
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(rows).toHaveCount(2);
  await expect(status).toHaveValue('');
  await expect(orderId).toHaveValue('');
});

test('reconciles cancellation using the applied filters while preserving field edits', async ({ page }) => {
  let order = pending;
  await page.route((url) => url.pathname === ordersPath, (route, request) => {
    const status = new URL(request.url()).searchParams.get('status');
    return route.fulfill({ json: { data: !status || order.status === status ? [order] : [] } });
  });
  await page.route(`**${ordersPath}/${pending.id}/cancel`, (route) => {
    expect(route.request().method()).toBe('PATCH');
    order = { ...order, status: 'CANCELLED' };
    return route.fulfill({ json: { data: { id: order.id, status: order.status, updatedAt: order.createdAt } } });
  });

  await page.goto('/orders');
  const status = page.getByRole('combobox', { name: 'Status' });
  const apply = page.getByRole('button', { name: 'Apply' });
  await status.selectOption('PENDING');
  await apply.click();
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await status.selectOption('CANCELLED');
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Cancel order' }).click();
  await expect(page.getByRole('status')).toHaveText('No orders match your filters.');
  await expect(status).toHaveValue('CANCELLED');

  await apply.click();
  await expect(page.getByRole('listitem')).toContainText('CANCELLED');
});

test('keeps newer results when an older search response arrives later', async ({ page }) => {
  // Keep the older request deliverable even when the page aborts it.
  await page.addInitScript(() => {
    const originalFetch = window.fetch.bind(window);
    window.fetch = (input, init) => originalFetch(input, input === '/api/v1/orders?status=PENDING'
      ? { ...init, signal: undefined }
      : init);
  });
  const olderSearch = `${ordersPath}?status=PENDING`;
  let releaseOlderSearch!: () => void;
  const olderSearchGate = new Promise<void>((resolve) => { releaseOlderSearch = resolve; });
  await page.route((url) => url.pathname === ordersPath, async (route, request) => {
    const status = new URL(request.url()).searchParams.get('status');
    if (status === 'PENDING') await olderSearchGate;
    await route.fulfill({ json: { data: status === 'PENDING' ? [pending] : [accepted] } });
  });

  await page.goto('/orders');
  const status = page.getByRole('combobox', { name: 'Status' });
  const apply = page.getByRole('button', { name: 'Apply' });
  const rows = page.getByRole('listitem');
  await expect(rows).toHaveCount(1);
  await status.selectOption('PENDING');
  const started = page.waitForRequest((request) => request.url().endsWith(olderSearch));
  await apply.click();
  await started;
  await status.selectOption('ACCEPTED');
  await apply.click();
  await expect(rows).toContainText('ACCEPTED');

  const finished = page.waitForEvent('requestfinished', (request) => request.url().endsWith(olderSearch));
  releaseOlderSearch();
  await finished;
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await expect(rows).toContainText('ACCEPTED');
});

test('S3-F09-T07 Customer dates survive refresh and cancellation with unapplied edits', async ({ page }) => {
  const day = '2026-11-26';
  const prior = { ...pending, id: accepted.id, createdAt: '2026-11-25T16:59:59.999Z' };
  let order = pending;
  const queries: string[] = [];
  await page.route((url) => url.pathname === ordersPath, (route, request) => {
    const url = new URL(request.url());
    queries.push(url.search);
    const data = url.searchParams.get('from') === day && url.searchParams.get('through') === day
      ? [order].filter((entry) => entry.status === url.searchParams.get('status'))
      : [order, prior];
    return route.fulfill({ json: { data } });
  });
  await page.route(`**${ordersPath}/${pending.id}/cancel`, (route) => {
    order = { ...order, status: 'CANCELLED' };
    return route.fulfill({ json: { data: { id: order.id, status: order.status, updatedAt: order.createdAt } } });
  });

  await page.goto('/orders');
  const form = page.getByRole('form', { name: 'Filter orders' });
  const from = form.getByLabel('From', { exact: true });
  const through = form.getByLabel('Through', { exact: true });
  const rows = page.getByRole('listitem');
  await expect(rows).toHaveCount(2);
  const initialQueries = [...queries];
  await from.fill(day);
  await through.fill('2026-11-25');
  await form.getByRole('button', { name: 'Apply' }).click();
  await expect(form.getByRole('alert')).toContainText('on or before');
  expect(queries).toEqual(initialQueries);

  await through.fill(day);
  await form.getByRole('combobox', { name: 'Status', exact: true }).selectOption('PENDING');
  await form.getByRole('button', { name: 'Apply' }).click();
  await expect(rows).toHaveCount(1);
  await through.fill('2026-11-27');
  const refresh = page.waitForRequest((request) => new URL(request.url()).pathname === ordersPath);
  await page.getByRole('button', { name: 'Refresh orders' }).click();
  expect(new URL((await refresh).url()).searchParams.get('through')).toBe(day);
  await expect(rows).toHaveCount(1);

  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Cancel order' }).click();
  await expect(page.getByText('No orders match your filters.', { exact: true })).toBeVisible();
  expect(new URLSearchParams(queries.at(-1)).get('through')).toBe(day);
  await expect(through).toHaveValue('2026-11-27');
  await form.getByRole('button', { name: 'Clear' }).click();
  await expect(from).toHaveValue('');
  await expect(through).toHaveValue('');
  await expect(rows).toHaveCount(2);
});

const operatorOrdersPath = '/api/v1/operator/orders';
const salesPath = '/api/v1/operator/reports/sales';

test.describe('S3-F09-T07 Operator filters and reporting', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/v1/auth/me', (route) => route.fulfill({
      json: { data: { id: 'operator', email: 'operator@campusbite.test', role: 'OPERATOR' } },
    }));
  });

  test('combines café filters and drops an order after payment changes its match', async ({ page }) => {
    let order = accepted;
    const queries: URLSearchParams[] = [];
    await page.route((url) => url.pathname === operatorOrdersPath, (route, request) => {
      const query = new URL(request.url()).searchParams;
      queries.push(query);
      const data = query.size === 0 ? [pending, order] : query.get('paymentStatus') === order.paymentStatus ? [order] : [];
      return route.fulfill({ json: { data } });
    });
    await page.route(`**${operatorOrdersPath}/${accepted.id}/payment`, (route) => {
      expect(route.request().postDataJSON()).toEqual({ paymentStatus: 'PAID_SIMULATED' });
      order = { ...order, paymentStatus: 'PAID_SIMULATED' };
      return route.fulfill({ json: { data: { id: order.id, paymentStatus: order.paymentStatus, updatedAt: order.createdAt } } });
    });
    await page.goto('/operator/orders');
    const form = page.getByRole('form', { name: 'Filter orders' });
    const rows = page.getByRole('article');
    await expect(rows).toHaveCount(2);
    await expect(rows.filter({ hasText: accepted.id })).toHaveCount(1);
    await form.getByLabel('Full order ID').fill(accepted.id);
    await form.getByRole('combobox', { name: 'Status', exact: true }).selectOption('ACCEPTED');
    await form.getByRole('combobox', { name: 'Payment status' }).selectOption('UNPAID');
    await form.getByLabel('From', { exact: true }).fill('2026-11-26');
    await form.getByLabel('Through', { exact: true }).fill('2026-11-26');
    await form.getByRole('button', { name: 'Apply' }).click();
    await expect(rows).toHaveCount(1);
    const applied = { from: '2026-11-26', through: '2026-11-26', orderId: accepted.id, status: 'ACCEPTED', paymentStatus: 'UNPAID' };
    expect(Object.fromEntries(queries.at(-1)!)).toEqual(applied);

    await form.getByRole('combobox', { name: 'Payment status' }).selectOption('PAID_SIMULATED');
    await rows.getByRole('button', { name: 'Mark paid (simulated)' }).click();
    await expect(page.getByText('No orders match your filters.', { exact: true })).toBeVisible();
    expect(Object.fromEntries(queries.at(-1)!)).toEqual(applied);
    await form.getByRole('button', { name: 'Apply' }).click();
    await expect(rows).toContainText('Paid (simulated)');
    await form.getByRole('button', { name: 'Clear' }).click();
    await expect(rows).toHaveCount(2);
    expect(queries.at(-1)?.size).toBe(0);
  });

  test('keeps the latest Operator search when an older response arrives and shows safe request errors', async ({ page }) => {
    await page.addInitScript(() => {
      const originalFetch = window.fetch.bind(window);
      window.fetch = (input, init) => originalFetch(input, input === '/api/v1/operator/orders?status=PENDING'
        ? { ...init, signal: undefined }
        : init);
    });
    let releaseOlder!: () => void;
    const olderGate = new Promise<void>((resolve) => { releaseOlder = resolve; });
    await page.route((url) => url.pathname === operatorOrdersPath, async (route, request) => {
      const status = new URL(request.url()).searchParams.get('status');
      if (status === 'READY') {
        await route.fulfill({ status: 500, body: 'Unexpected details' });
        return;
      }
      if (status === 'PENDING') await olderGate;
      await route.fulfill({ json: { data: status === 'PENDING' ? [pending] : [accepted] } });
    });

    await page.goto('/operator/orders');
    const form = page.getByRole('form', { name: 'Filter orders' });
    const status = form.getByRole('combobox', { name: 'Status', exact: true });
    const apply = form.getByRole('button', { name: 'Apply' });
    const rows = page.getByRole('article');
    await expect(rows).toContainText('ACCEPTED');
    try {
      await status.selectOption('PENDING');
      const started = page.waitForRequest((request) => request.url().endsWith('?status=PENDING'));
      await apply.click();
      await started;
      await expect(page.getByText('Loading incoming café orders…')).toBeVisible();
      await status.selectOption('ACCEPTED');
      await apply.click();
      await expect(rows).toContainText('ACCEPTED');
      const finished = page.waitForEvent('requestfinished', (request) => request.url().endsWith('?status=PENDING'));
      releaseOlder();
      await finished;
      await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      await expect(rows).toContainText('ACCEPTED');
    } finally {
      releaseOlder();
    }
    await status.selectOption('READY');
    await apply.click();
    await expect(page.getByRole('alert')).toContainText('Could not load café orders');
    await expect(rows).toHaveCount(0);
    await expect(page.getByText('Unexpected details')).toHaveCount(0);
    await expect(page.getByText('No orders match your filters.')).toHaveCount(0);
  });

  test('shows report totals, loading, empty dates and errors without retaining earlier totals', async ({ page }) => {
    await page.route((url) => url.pathname === operatorOrdersPath, (route) => route.fulfill({ json: { data: [] } }));
    let releaseEmpty!: () => void;
    const emptyGate = new Promise<void>((resolve) => { releaseEmpty = resolve; });
    const requested: string[] = [];
    await page.route((url) => url.pathname === salesPath, async (route, request) => {
      const query = new URL(request.url()).searchParams;
      const from = query.get('from');
      expect(query.get('through')).toBe(from);
      requested.push(from!);
      if (from === '2026-11-28') {
        await route.fulfill({ status: 500, json: { error: { message: 'Internal details' } } });
        return;
      }
      const empty = from === '2026-11-27';
      if (empty) await emptyGate;
      await route.fulfill({ json: { data: {
        from, through: from, timeZone: 'Asia/Bangkok', dateField: 'createdAt',
        completedOrderCount: empty ? 0 : 2, salesTotalSatang: empty ? 0 : 28500,
        products: empty ? [] : [{
          menuItemId: 'latte', menuItemName: 'Iced Latte', quantity: 3, salesTotalSatang: 20000,
        }],
      } } });
    });
    await page.goto('/operator/orders');
    const sales = page.getByRole('region', { name: 'Sales summary' });
    const from = sales.getByLabel('Order placed from');
    const through = sales.getByLabel('Order placed through');
    const view = sales.getByRole('button', { name: 'View summary' });
    await view.click();
    await expect(sales.getByRole('alert')).toContainText('Enter both');
    await from.fill('2025-01-01');
    await through.fill('2026-01-02');
    await view.click();
    await expect(sales.getByRole('alert')).toContainText('366 calendar days');
    expect(requested).toEqual([]);

    await from.fill('2026-11-26');
    await through.fill('2026-11-26');
    await view.click();
    await expect(sales.getByText('Completed and simulated-paid orders placed during the selected period.', { exact: true })).toBeVisible();
    await expect(sales.getByText(/2026-11-26.*2026-11-26.*Asia\/Bangkok/)).toBeVisible();
    await expect(sales.getByText('285.00 THB', { exact: true })).toBeVisible();
    await expect(sales.getByText('2', { exact: true })).toBeVisible();
    const product = sales.getByRole('row', { name: /Iced Latte/ });
    await expect(product.getByRole('cell', { name: '3', exact: true })).toBeVisible();
    await expect(product.getByRole('cell', { name: '200.00 THB' })).toBeVisible();

    try {
      await from.fill('2026-11-27');
      await through.fill('2026-11-27');
      await view.click();
      await expect(sales.getByRole('status')).toContainText('Loading sales summary');
      await expect(product).toHaveCount(0);
    } finally {
      releaseEmpty();
    }
    await expect(sales.getByText('No completed and simulated-paid orders in this period.')).toBeVisible();
    await expect(sales.getByText('0.00 THB', { exact: true })).toBeVisible();
    await from.fill('2026-11-28');
    await through.fill('2026-11-28');
    await view.click();
    await expect(sales.getByRole('alert')).toContainText('Could not load the sales summary');
    await expect(sales.getByText('0.00 THB', { exact: true })).toHaveCount(0);
    await expect(sales.getByText('Internal details')).toHaveCount(0);
  });
});
