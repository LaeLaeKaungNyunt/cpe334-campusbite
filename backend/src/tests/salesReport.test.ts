import { createHash, randomUUID } from 'node:crypto';
import { OrderStatus, PaymentStatus, UserRole, type Prisma } from '@prisma/client';
import request, { type Response } from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { app } from '../app.js';
import { prisma } from '../lib/prisma.js';
import { SESSION_COOKIE_NAME } from '../middleware/auth.js';
import { readOrderSnapshot } from './orderReadSnapshot.js';

const salesPath = '/api/v1/operator/reports/sales';
const reportDay = '2026-11-26';
const placementTime = '2026-11-26T10:00:00.000Z';
const sameDayQuery = `?from=${reportDay}&through=${reportDay}`;

function expectError(response: Response, status: number, code: string) {
  expect(response.status).toBe(status);
  expect(response.body).toEqual({ error: { code, message: expect.any(String) } });
}

function report(from: string, through = from, completedOrderCount = 0, salesTotalSatang = 0, products: unknown[] = []) {
  return { data: { from, through, timeZone: 'Asia/Bangkok', dateField: 'createdAt', completedOrderCount, salesTotalSatang, products } };
}

function line(menuItemId: string, quantity: number, unitPriceSatang: number) {
  return { menuItemId, quantity, unitPriceSatang, lineTotalSatang: quantity * unitPriceSatang };
}

async function sessionCookie(userId: string, expiresAt = new Date(Date.now() + 60 * 60 * 1000)) {
  const token = randomUUID();
  await prisma.session.create({
    data: { userId, tokenHash: createHash('sha256').update(token).digest('hex'), expiresAt },
  });
  return `${SESSION_COOKIE_NAME}=${token}`;
}

describe('F-09 completed-sales report', () => {
  let customerA: string;
  let customerB: string;
  let operator: string;
  let operatorCookie: string;
  const userIds: string[] = [];
  const menuIds: string[] = [];

  const getReport = (query = sameDayQuery) => request(app).get(`${salesPath}${query}`).set('Cookie', operatorCookie);
  const savedState = () => readOrderSnapshot([customerA, customerB], menuIds);

  beforeAll(() => {
    const url = new URL(process.env.DATABASE_URL!);
    if (process.env.NODE_ENV !== 'test' || url.port !== '5434' || !/(^|[_-])test($|[_-])/i.test(url.pathname.slice(1))) {
      throw new Error('F-09 sales tests require an isolated PostgreSQL test database on port 5434.');
    }
  });

  beforeEach(async () => {
    customerA = randomUUID();
    customerB = randomUUID();
    operator = randomUUID();
    userIds.push(customerA, customerB, operator);
    await prisma.user.createMany({
      data: [customerA, customerB, operator].map((id) => ({
        id,
        role: id === operator ? UserRole.OPERATOR : UserRole.CUSTOMER,
        email: `f09-sales-${id}@campusbite.test`,
        passwordHash: 'test-only-not-used',
      })),
    });
    operatorCookie = await sessionCookie(operator);
  });

  afterEach(async () => {
    if (userIds.length === 0) return;
    await prisma.$transaction([
      prisma.order.deleteMany({ where: { customerId: { in: userIds } } }),
      prisma.user.deleteMany({ where: { id: { in: userIds } } }),
      prisma.menuItem.deleteMany({ where: { id: { in: menuIds } } }),
    ]);
    userIds.length = 0;
    menuIds.length = 0;
  });

  afterAll(() => prisma.$disconnect());

  async function menuItem(name: string, priceSatang = 6500) {
    const item = await prisma.menuItem.create({
      data: { name, priceSatang, stockQuantity: 5, isActive: true },
    });
    menuIds.push(item.id);
    return item;
  }

  function placeOrder(
    customerId: string,
    items: Prisma.OrderItemUncheckedCreateWithoutOrderInput[],
    options: { createdAt?: string; status?: OrderStatus; paymentStatus?: PaymentStatus; totalSatang?: number } = {},
  ) {
    return prisma.order.create({
      data: {
        customerId,
        status: options.status ?? OrderStatus.COMPLETED,
        paymentStatus: options.paymentStatus ?? PaymentStatus.PAID_SIMULATED,
        totalSatang: options.totalSatang ?? items.reduce((sum, item) => sum + item.lineTotalSatang, 0),
        createdAt: new Date(options.createdAt ?? placementTime),
        items: { create: items },
      },
    });
  }

  it('S3-F09-T02: requires an active Operator session before validating the period', async () => {
    const path = `${salesPath}?from=invalid`;
    const expired = await sessionCookie(operator, new Date(Date.now() - 60 * 1000));
    const customerCookie = await sessionCookie(customerA);

    expectError(await request(app).get(path), 401, 'UNAUTHORIZED');
    expectError(await request(app).get(path).set('Cookie', expired), 401, 'UNAUTHORIZED');
    expectError(await request(app).get(path).set('Cookie', customerCookie), 403, 'FORBIDDEN');
  });

  it.each([
    ['both dates missing', ''],
    ['from missing', '?through=2026-11-26'],
    ['through missing', '?from=2026-11-26'],
    ['a blank date', '?from=&through=2026-11-26'],
    ['a malformed date', '?from=2026-11-6&through=2026-11-26'],
    ['an impossible date', '?from=2026-02-29&through=2026-03-01'],
    ['reversed dates', '?from=2026-11-27&through=2026-11-26'],
    ['a 367-day period', '?from=2025-01-01&through=2026-01-02'],
    ['a repeated from', `${sameDayQuery}&from=2026-11-26`],
    ['a repeated through', `${sameDayQuery}&through=2026-11-26`],
    ['an unsupported parameter', `${sameDayQuery}&status=COMPLETED`],
    ['an array parameter', `${sameDayQuery}&from%5B%5D=2026-11-26`],
    ['an object parameter', `${sameDayQuery}&through%5Bdate%5D=2026-11-26`],
  ])('S3-F09-T04: rejects %s', async (_label, query) => {
    const item = await menuItem('Invalid period fixture');
    await prisma.$transaction([
      placeOrder(customerA, [line(item.id, 2, 6500)]),
      placeOrder(customerB, [line(item.id, 1, 6500)], { paymentStatus: PaymentStatus.UNPAID }),
    ]);
    const beforeRequest = await savedState();
    expectError(await getReport(query), 400, 'INVALID_REPORT_PERIOD');
    expect(await savedState()).toEqual(beforeRequest);
  });

  it('S3-F09-T05: includes only the orders within the Bangkok midnight boundaries', async () => {
    const item = await menuItem('Boundary fixture', 100);
    await prisma.$transaction([
      placeOrder(customerA, [line(item.id, 1, 100)], { createdAt: '2026-11-25T16:59:59.999Z' }),
      placeOrder(customerA, [line(item.id, 1, 100)], { createdAt: '2026-11-25T17:00:00.000Z', totalSatang: 900 }),
      placeOrder(customerB, [line(item.id, 1, 100)], { createdAt: '2026-11-26T16:59:59.999Z' }),
      placeOrder(customerB, [line(item.id, 1, 100)], { createdAt: '2026-11-26T17:00:00.000Z' }),
    ]);

    const response = await getReport();
    expect(response.status).toBe(200);
    expect(response.body).toEqual(report(reportDay, reportDay, 2, 200, [
      { menuItemId: item.id, menuItemName: item.name, quantity: 2, salesTotalSatang: 200 },
    ]));
  });

  it('S3-F09-T05: accepts an empty 366-day period', async () => {
    const response = await getReport('?from=2025-01-01&through=2026-01-01');
    expect(response.status).toBe(200);
    expect(response.body).toEqual(report('2025-01-01', '2026-01-01'));
  });

  it('S3-F09-T06: groups eligible saved lines by product ID after price, name and activation changes', async () => {
    const latte = await menuItem('Iced Latte');
    const sandwich = await menuItem('Chicken Sandwich', 8500);
    await prisma.$transaction([
      placeOrder(customerA, [line(latte.id, 2, 6500)]),
      placeOrder(customerB, [line(latte.id, 1, 7000), line(sandwich.id, 1, 8500)]),
      placeOrder(customerA, [line(latte.id, 1, 14000)], { paymentStatus: PaymentStatus.UNPAID }),
      placeOrder(customerB, [line(latte.id, 1, 15000)], { status: OrderStatus.READY }),
      placeOrder(customerA, [line(sandwich.id, 1, 16000)], { status: OrderStatus.PENDING, paymentStatus: PaymentStatus.UNPAID }),
      placeOrder(customerB, [line(sandwich.id, 1, 17000)], { status: OrderStatus.CANCELLED, paymentStatus: PaymentStatus.UNPAID }),
      prisma.menuItem.update({ where: { id: latte.id }, data: { name: sandwich.name, priceSatang: 9000, isActive: false } }),
    ]);

    const beforeRequest = await savedState();
    const response = await getReport();
    expect(response.status).toBe(200);
    expect(response.body).toEqual(report(reportDay, reportDay, 2, 28500, [
      { menuItemId: latte.id, menuItemName: sandwich.name, quantity: 3, salesTotalSatang: 20000 },
      { menuItemId: sandwich.id, menuItemName: sandwich.name, quantity: 1, salesTotalSatang: 8500 },
    ]));
    expect(await savedState()).toEqual(beforeRequest);
  });

  it('S3-F09-T06: breaks product quantity ties by ID and keeps totals larger than a PostgreSQL integer', async () => {
    const first = await menuItem('First product');
    const second = await menuItem('Second product');
    await prisma.$transaction([
      placeOrder(customerA, [line(first.id, 1, 2_000_000_000)]),
      placeOrder(customerB, [line(second.id, 1, 2_000_000_000)]),
    ]);
    const ids = [first.id, second.id].sort();

    const response = await getReport();
    expect(response.status).toBe(200);
    expect(response.body).toEqual(report(reportDay, reportDay, 2, 4_000_000_000, ids.map((id) => ({
      menuItemId: id,
      menuItemName: id === first.id ? first.name : second.name,
      quantity: 1,
      salesTotalSatang: 2_000_000_000,
    }))));
  });

  it('S3-F09-T06: adds a late F-08 payment to the placement-period report', async () => {
    const day = '2024-05-17';
    const item = await menuItem('Historical item', 9500);
    const order = await placeOrder(customerA, [line(item.id, 2, 6500)], {
      createdAt: '2024-05-17T10:00:00.000Z',
      paymentStatus: PaymentStatus.UNPAID,
    });
    const query = `?from=${day}&through=${day}`;

    const before = await getReport(query);
    expect(before.status).toBe(200);
    expect(before.body).toEqual(report(day));

    const payment = await request(app).patch(`/api/v1/operator/orders/${order.id}/payment`).set('Cookie', operatorCookie)
      .send({ paymentStatus: PaymentStatus.PAID_SIMULATED });
    expect(payment.status).toBe(200);
    expect(payment.body.data).toMatchObject({ id: order.id, paymentStatus: PaymentStatus.PAID_SIMULATED });
    expect(Date.parse(payment.body.data.updatedAt)).toBeGreaterThan(Date.parse('2024-05-17T17:00:00.000Z'));

    const after = await getReport(query);
    expect(after.status).toBe(200);
    expect(after.body).toEqual(report(day, day, 1, 13000, [
      { menuItemId: item.id, menuItemName: item.name, quantity: 2, salesTotalSatang: 13000 },
    ]));
  });

  it('reads coherent totals and product labels while another transaction changes both', async () => {
    const item = await menuItem('Original label');
    await placeOrder(customerA, [line(item.id, 1, 6500)]);
    const unpaid = await placeOrder(customerB, [line(item.id, 2, 6500)], { paymentStatus: PaymentStatus.UNPAID });

    const during = await prisma.$transaction(async (tx) => {
      await tx.order.update({ where: { id: unpaid.id }, data: { paymentStatus: PaymentStatus.PAID_SIMULATED } });
      await tx.menuItem.update({ where: { id: item.id }, data: { name: 'Committed label' } });
      return await getReport();
    });
    expect(during.status).toBe(200);
    expect(during.body).toEqual(report(reportDay, reportDay, 1, 6500, [
      { menuItemId: item.id, menuItemName: item.name, quantity: 1, salesTotalSatang: 6500 },
    ]));

    const after = await getReport();
    expect(after.status).toBe(200);
    expect(after.body).toEqual(report(reportDay, reportDay, 2, 19500, [
      { menuItemId: item.id, menuItemName: 'Committed label', quantity: 3, salesTotalSatang: 19500 },
    ]));
  });
});
