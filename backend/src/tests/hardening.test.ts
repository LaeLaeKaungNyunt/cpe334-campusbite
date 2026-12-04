import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { OrderStatus, Prisma, UserRole } from '@prisma/client';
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

async function hardeningSession(role: UserRole) {
  const user = await prisma.user.findUniqueOrThrow({
    where: { email: role === UserRole.OPERATOR ? 'operator@campusbite.test' : 'customer1@campusbite.test', role },
    select: { id: true },
  });
  const token = randomBytes(32).toString('hex');
  const session = await prisma.session.create({
    data: {
      userId: user.id,
      tokenHash: createHash('sha256').update(token).digest('hex'),
      expiresAt: new Date(Date.now() + 3_600_000),
    },
    select: { id: true },
  });
  return { id: session.id, cookie: `${SESSION_COOKIE_NAME}=${token}` };
}

it.each([
  ['guest', 401, 'UNAUTHORIZED'],
  ['customer', 403, 'FORBIDDEN'],
] as const)('S3-F10-T01 enforces the Operator guard for a %s even when fulfillment JSON is malformed', async (caller, status, code) => {
  const session = caller === 'customer' ? await hardeningSession(UserRole.CUSTOMER) : null;
  try {
    const call = request(app).patch(`/api/v1/operator/orders/${randomUUID()}/status`)
      .type('json').send('{"status":');
    if (session) call.set('Cookie', session.cookie);
    const response = await call;
    expect.soft(response.status).toBe(status);
    expect(response.body).toEqual({ error: { code, message: expect.any(String) } });
  } finally {
    if (session) await prisma.session.deleteMany({ where: { id: session.id } });
  }
});

async function withReservedStock(check: (fixture: {
  itemId: string; orderId: string; customerCookie: string; operatorCookie: string;
}) => Promise<void>) {
  const sessionIds: string[] = [];
  const itemId = randomUUID();
  try {
    const customer = await hardeningSession(UserRole.CUSTOMER);
    sessionIds.push(customer.id);
    const operator = await hardeningSession(UserRole.OPERATOR);
    sessionIds.push(operator.id);
    await prisma.menuItem.create({
      data: { id: itemId, name: `F10 fixture ${itemId}`, priceSatang: 6500, stockQuantity: 6, isActive: true },
    });
    const checkout = await request(app).post('/api/v1/orders').set('Cookie', customer.cookie)
      .send({ items: [{ menuItemId: itemId, quantity: 2 }] });
    expect(checkout.status).toBe(201);
    expect(await prisma.menuItem.findUnique({ where: { id: itemId } })).toMatchObject({ stockQuantity: 4 });
    await check({ itemId, orderId: checkout.body.data.id, customerCookie: customer.cookie, operatorCookie: operator.cookie });
  } finally {
    await prisma.$transaction([
      prisma.order.deleteMany({ where: { items: { some: { menuItemId: itemId } } } }),
      prisma.menuItem.deleteMany({ where: { id: itemId } }),
      prisma.session.deleteMany({ where: { id: { in: sessionIds } } }),
    ]);
  }
}

async function raceWrites(lock: Prisma.Sql, first: request.Test, second: request.Test) {
  const { responses, overlapped } = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw(lock);
    let finished = 0;
    const responses = Promise.allSettled([first, second].map(async (call) => {
      try {
        return await call;
      } finally {
        finished++;
      }
    }));
    // Observe both requests waiting for the fixture row before releasing it.
    const deadline = Date.now() + 2_000;
    while (finished === 0 && Date.now() < deadline) {
      await tx.$executeRaw`SELECT pg_stat_clear_snapshot()`;
      const [{ waiters }] = await tx.$queryRaw<{ waiters: number }[]>`
        WITH RECURSIVE blocked(pid) AS (
          SELECT pg_backend_pid()
          UNION
          SELECT activity.pid FROM pg_stat_activity AS activity
          JOIN blocked ON blocked.pid = ANY(pg_blocking_pids(activity.pid))
        )
        SELECT (COUNT(*) - 1)::int AS waiters FROM blocked
      `;
      if (waiters >= 2) return { responses, overlapped: true };
      await delay(10);
    }
    return { responses, overlapped: false };
  });
  const results = (await responses).map((result) => {
    if (result.status === 'rejected') throw result.reason;
    return result.value;
  });
  expect(overlapped, `expected competing writes to overlap, got HTTP ${results.map((result) => result.status).join('/')}`).toBe(true);
  return results;
}

it('S3-F10-T02 preserves the restored units when a stock edit races cancellation', async () => {
  await withReservedStock(async ({ itemId, orderId, customerCookie, operatorCookie }) => {
    const [edit, cancellation] = await raceWrites(
      Prisma.sql`SELECT id FROM "MenuItem" WHERE id = ${itemId}::uuid FOR UPDATE`,
      request(app).patch(`/api/v1/operator/menu-items/${itemId}/stock`).set('Cookie', operatorCookie)
        .send({ stockQuantity: 5, expectedStockQuantity: 4 }),
      request(app).patch(`/api/v1/orders/${orderId}/cancel`).set('Cookie', customerCookie),
    );
    expect(cancellation.status).toBe(200);
    expect(await prisma.order.findUnique({ where: { id: orderId } })).toMatchObject({ status: OrderStatus.CANCELLED });
    if (edit.status === 200) {
      expect(edit.body.data.stockQuantity).toBe(5);
    } else {
      expect(edit.status).toBe(409);
      expect(edit.body.error.code).toBe('STOCK_CHANGED');
    }
    expect(await prisma.menuItem.findUnique({ where: { id: itemId } }))
      .toMatchObject({ stockQuantity: edit.status === 200 ? 7 : 6 });
  });
}, 10_000);

it.each([
  ['truncated JSON', '{"email":'],
  ['a null body', 'null'],
])('S3-F10-T08 rejects login with %s using the safe client error', async (_label, body) => {
  const response = await request(app).post('/api/v1/auth/login').type('json').send(body);

  expect.soft(response.status).toBe(400);
  expect(response.body).toEqual({
    error: { code: 'BAD_REQUEST', message: expect.any(String) },
  });
  expect(response.headers['set-cookie']).toBeUndefined();
});

it('S3-F10-T08 denies an invalidly encoded session cookie with the standard authentication error', async () => {
  const response = await request(app).get('/api/v1/auth/me')
    .set('Cookie', `${SESSION_COOKIE_NAME}=%`);

  expect.soft(response.status).toBe(401);
  expect(response.body).toEqual({
    error: { code: 'UNAUTHORIZED', message: expect.any(String) },
  });
});

it('S3-F10-T03 commits exactly one outcome when acceptance races cancellation', async () => {
  await withReservedStock(async ({ itemId, orderId, customerCookie, operatorCookie }) => {
    const [acceptance, cancellation] = await raceWrites(
      Prisma.sql`SELECT id FROM "Order" WHERE id = ${orderId}::uuid FOR UPDATE`,
      request(app).patch(`/api/v1/operator/orders/${orderId}/accept`).set('Cookie', operatorCookie)
        .send({ estimatedPrepMinutes: 20 }),
      request(app).patch(`/api/v1/orders/${orderId}/cancel`).set('Cookie', customerCookie),
    );
    expect([acceptance.status, cancellation.status].sort()).toEqual([200, 409]);
    const accepted = acceptance.status === 200;
    expect((accepted ? cancellation : acceptance).body.error.code).toBe('ORDER_NOT_PENDING');

    const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(order).toMatchObject({ status: accepted ? OrderStatus.ACCEPTED : OrderStatus.CANCELLED, totalSatang: 13000 });
    if (accepted) expect(order.estimatedReadyAt).toBeInstanceOf(Date);
    expect(order.estimatedReadyAt?.toISOString() ?? null).toBe(accepted ? acceptance.body.data.estimatedReadyAt : null);
    expect(await prisma.menuItem.findUnique({ where: { id: itemId } }))
      .toMatchObject({ stockQuantity: accepted ? 4 : 6 });
  });
}, 10_000);
