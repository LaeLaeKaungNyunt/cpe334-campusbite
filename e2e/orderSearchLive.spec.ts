import { randomUUID } from 'node:crypto';
import { OrderStatus, PaymentStatus, PrismaClient, UserRole } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { expect, test, type Page } from '@playwright/test';

const prisma = new PrismaClient({ datasourceUrl: process.env.TEST_DATABASE_URL });
const day = '2031-06-18';
const password = 'F09 synthetic browser test only';

async function signIn(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('Email Address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  const response = page.waitForResponse((result) => new URL(result.url()).pathname === '/api/v1/auth/login');
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  expect((await response).status()).toBe(200);
}

test.afterAll(async () => {
  await prisma.$disconnect();
});

test('S3-F09-T07 Chromium smoke with the real Customer and Operator APIs', async ({ page, browser, baseURL }) => {
  const database = new URL(process.env.TEST_DATABASE_URL!);
  expect(database.port).toBe('5434');
  const customerId = randomUUID();
  const otherCustomerId = randomUUID();
  const operatorId = randomUUID();
  const menuId = randomUUID();
  const customerEmail = `f09-live-${customerId}@campusbite.test`;
  const operatorEmail = `f09-live-${operatorId}@campusbite.test`;
  const menuName = `F-09 test tea ${menuId.slice(0, 8)}`;
  const userIds = [customerId, otherCustomerId, operatorId];

  try {
    const passwordHash = await bcrypt.hash(password, 4);
    await prisma.user.createMany({ data: [
      { id: customerId, email: customerEmail, passwordHash, role: UserRole.CUSTOMER },
      { id: otherCustomerId, email: `f09-live-${otherCustomerId}@campusbite.test`, passwordHash, role: UserRole.CUSTOMER },
      { id: operatorId, email: operatorEmail, passwordHash, role: UserRole.OPERATOR },
    ] });
    await prisma.menuItem.create({
      data: { id: menuId, name: menuName, priceSatang: 10000, stockQuantity: 10, isActive: true },
    });
    function place(customerId: string, createdAt: string, status: OrderStatus = OrderStatus.PENDING,
      paymentStatus: PaymentStatus = PaymentStatus.UNPAID) {
      return prisma.order.create({ data: {
        customerId, createdAt: new Date(createdAt), status, paymentStatus, totalSatang: 6500,
        items: { create: { menuItemId: menuId, quantity: 1, unitPriceSatang: 6500, lineTotalSatang: 6500 } },
      } });
    }
    const [own, prior, target] = await prisma.$transaction([
      place(customerId, '2031-06-17T17:00:00.000Z'),
      place(customerId, '2031-06-17T16:59:59.999Z'),
      place(otherCustomerId, '2031-06-18T10:00:00.000Z'),
      place(otherCustomerId, '2031-06-18T11:00:00.000Z', OrderStatus.COMPLETED, PaymentStatus.PAID_SIMULATED),
    ]);

    await signIn(page, customerEmail);
    await page.goto('/orders');
    const customerFilters = page.getByRole('form', { name: 'Filter orders' });
    const customerRows = page.getByRole('listitem');
    await expect(customerRows).toHaveCount(2);
    await expect(customerRows.filter({ has: page.locator(`a[href="/orders/${prior.id}"]`) })).toBeVisible();
    await customerFilters.getByRole('combobox', { name: 'Status', exact: true }).selectOption('PENDING');
    await customerFilters.getByLabel('From', { exact: true }).fill(day);
    await customerFilters.getByLabel('Through', { exact: true }).fill(day);
    await customerFilters.getByRole('button', { name: 'Apply' }).click();
    await expect(customerRows).toHaveCount(1);
    await expect(customerRows.getByRole('link')).toHaveAttribute('href', `/orders/${own.id}`);
    page.once('dialog', (dialog) => dialog.accept());
    await customerRows.getByRole('button', { name: 'Cancel order' }).click();
    await expect(page.getByText('No orders match your filters.', { exact: true })).toBeVisible();
    await page.goto('/operator/orders');
    await expect(page.getByRole('heading', { name: /Access Forbidden/ })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Sales summary' })).toHaveCount(0);

    const operator = await browser.newContext({ baseURL });
    try {
      const staff = await operator.newPage();
      await signIn(staff, operatorEmail);
      await staff.goto('/operator/orders');
      const filters = staff.getByRole('form', { name: 'Filter orders' });
      await filters.getByLabel('Full order ID').fill(target.id);
      await filters.getByRole('combobox', { name: 'Payment status' }).selectOption('UNPAID');
      await filters.getByLabel('From', { exact: true }).fill(day);
      await filters.getByLabel('Through', { exact: true }).fill(day);
      await filters.getByRole('button', { name: 'Apply' }).click();
      const cards = staff.getByRole('article');
      await expect(cards).toHaveCount(1);
      await expect(cards.getByText(target.id, { exact: true })).toBeVisible();
      const refresh = staff.waitForRequest((request) => {
        const url = new URL(request.url());
        return url.pathname === '/api/v1/operator/orders' && url.searchParams.get('orderId') === target.id;
      });
      await staff.getByRole('button', { name: /Refresh Orders/ }).click();
      expect(new URL((await refresh).url()).searchParams.get('through')).toBe(day);
      await expect(cards).toHaveCount(1);

      const sales = staff.getByRole('region', { name: 'Sales summary' });
      await sales.getByLabel('Order placed from').fill(day);
      await sales.getByLabel('Order placed through').fill(day);
      await sales.getByRole('button', { name: 'View summary' }).click();
      await expect(sales.getByText('65.00 THB', { exact: true }).first()).toBeVisible();

      await cards.getByRole('combobox', { name: 'Estimated preparation time' }).selectOption('20');
      await cards.getByRole('button', { name: 'Accept Order' }).click();
      await cards.getByRole('button', { name: 'Start preparation' }).click();
      await cards.getByRole('button', { name: 'Mark ready' }).click();
      await cards.getByRole('button', { name: 'Complete order' }).click();
      await expect(cards.getByText('COMPLETED', { exact: true })).toBeVisible();
      await cards.getByRole('button', { name: 'Mark paid (simulated)' }).click();
      await expect(staff.getByText('No orders match your filters.', { exact: true })).toBeVisible();
      expect((await prisma.order.findUniqueOrThrow({ where: { id: target.id } })).paymentStatus).toBe(PaymentStatus.PAID_SIMULATED);
      await expect(sales.getByText('65.00 THB', { exact: true })).toHaveCount(0);

      await sales.getByRole('button', { name: 'View summary' }).click();
      await expect(sales.getByRole('row', { name: new RegExp(menuName) }).getByRole('cell', { name: '2', exact: true })).toBeVisible();
      await expect(sales.getByText('130.00 THB', { exact: true }).first()).toBeVisible();

      await filters.getByLabel('Full order ID').fill(prior.id);
      await filters.getByRole('combobox', { name: 'Status', exact: true }).selectOption('PENDING');
      await filters.getByLabel('From', { exact: true }).fill('2031-06-17');
      await filters.getByLabel('Through', { exact: true }).fill('2031-06-17');
      await filters.getByRole('button', { name: 'Apply' }).click();
      await expect(cards.getByText(prior.id, { exact: true })).toBeVisible();
      await cards.getByRole('button', { name: 'Cancel order' }).click();
      await expect(staff.getByText('No orders match your filters.', { exact: true })).toBeVisible();
      expect((await prisma.order.findUniqueOrThrow({ where: { id: prior.id } })).status).toBe(OrderStatus.CANCELLED);
    } finally {
      await operator.close();
    }
  } finally {
    await prisma.$transaction([
      prisma.order.deleteMany({ where: { customerId: { in: userIds } } }),
      prisma.user.deleteMany({ where: { id: { in: userIds } } }),
      prisma.menuItem.deleteMany({ where: { id: menuId } }),
    ]);
  }
});
