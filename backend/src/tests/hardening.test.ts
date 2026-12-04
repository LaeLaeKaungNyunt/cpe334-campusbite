import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { OrderStatus, UserRole } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { app } from '../app.js';
import { prisma } from '../lib/prisma.js';
import { SESSION_COOKIE_NAME } from '../middleware/auth.js';

beforeAll(async () => {
  const url = process.env.DATABASE_URL;
  const database = url && URL.canParse(url) ? new URL(url) : null;
  if (!database || !['localhost', '127.0.0.1', '[::1]'].includes(database.hostname) ||
      database.port !== '5434' || database.pathname !== '/campusbite_test') {
    throw new Error('F-10 hardening tests require the isolated local campusbite_test database on port 5434.');
  }
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

function malformedAcceptance(orderId: string) {
  return request(app)
    .patch(`/api/v1/operator/orders/${orderId}/accept`)
    .type('json')
    .send('{"estimatedPrepMinutes":');
}

it('S3-F10-T08 returns a controlled 400 for malformed F-04 acceptance JSON', async () => {
  const operator = await prisma.user.findUniqueOrThrow({
    where: { email: 'operator@campusbite.test', role: UserRole.OPERATOR },
    select: { id: true },
  });
  const customer = await prisma.user.findUniqueOrThrow({
    where: { email: 'customer1@campusbite.test', role: UserRole.CUSTOMER },
    select: { id: true },
  });
  const item = await prisma.menuItem.findFirstOrThrow({
    where: { name: 'Iced Latte', isActive: true },
    select: { id: true, priceSatang: true },
  });
  const token = randomBytes(32).toString('hex');
  const [session, order] = await prisma.$transaction([
    prisma.session.create({
      data: {
        userId: operator.id,
        tokenHash: createHash('sha256').update(token).digest('hex'),
        expiresAt: new Date(Date.now() + 3_600_000),
      },
      select: { id: true },
    }),
    prisma.order.create({
      data: {
        customerId: customer.id,
        status: OrderStatus.PENDING,
        totalSatang: item.priceSatang,
        items: {
          create: {
            menuItemId: item.id, quantity: 1, unitPriceSatang: item.priceSatang, lineTotalSatang: item.priceSatang,
          },
        },
      },
    }),
  ]);

  try {
    const response = await malformedAcceptance(order.id)
      .set('Cookie', `${SESSION_COOKIE_NAME}=${token}`);

    expect(await prisma.order.findUnique({ where: { id: order.id } })).toEqual(order);
    expect.soft(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: 'INVALID_PREP_ESTIMATE', message: expect.any(String) },
    });
  } finally {
    await prisma.$transaction([
      prisma.order.delete({ where: { id: order.id } }),
      prisma.session.deleteMany({ where: { id: session.id } }),
    ]);
  }
});

it('S3-F10-T08 requires authentication even when F-04 acceptance JSON is malformed', async () => {
  const response = await malformedAcceptance(randomUUID());
  expect(response.status).toBe(401);
  expect(response.body).toEqual({
    error: { code: 'UNAUTHORIZED', message: expect.any(String) },
  });
});

it('S3-F10-T08 rejects a Customer even when F-04 acceptance JSON is malformed', async () => {
  const customer = await prisma.user.findUniqueOrThrow({
    where: { email: 'customer1@campusbite.test', role: UserRole.CUSTOMER },
    select: { id: true },
  });
  const token = randomBytes(32).toString('hex');
  const session = await prisma.session.create({
    data: {
      userId: customer.id,
      tokenHash: createHash('sha256').update(token).digest('hex'),
      expiresAt: new Date(Date.now() + 3_600_000),
    },
    select: { id: true },
  });

  try {
    const response = await malformedAcceptance(randomUUID())
      .set('Cookie', `${SESSION_COOKIE_NAME}=${token}`);
    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      error: { code: 'FORBIDDEN', message: expect.any(String) },
    });
  } finally {
    await prisma.session.deleteMany({ where: { id: session.id } });
  }
});
