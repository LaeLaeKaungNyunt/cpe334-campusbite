import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OrderStatus, PaymentStatus, UserRole } from '@prisma/client';

const root = realpathSync(fileURLToPath(new URL('../../', import.meta.url)));
const backend = join(root, 'backend');
const require = createRequire(import.meta.url);
const databasePort = 55434;
const databaseName = 'campusbite_bench';
const seed = 33409;
const warmupCount = 10;
const requestCount = 100;
const thresholdMs = 2000;
const thresholdPercent = 95;

function run(command, args, options = {}) {
  return execFileSync(command, args, { encoding: 'utf8', windowsHide: true, ...options }).trim();
}

async function withDisposableDatabase(benchmark) {
  const cache = join(root, '.cache');
  mkdirSync(cache, { recursive: true });
  if (realpathSync(cache) !== cache) throw new Error('The benchmark cache must be inside this checkout.');
  const directory = mkdtempSync(join(cache, 'f09-benchmark-'));
  const dataDirectory = join(directory, 'postgres');
  const passwordFile = join(directory, 'init-password');
  const password = randomBytes(24).toString('hex');
  const postgresArgs = ['-D', dataDirectory];

  try {
    writeFileSync(passwordFile, password + '\n', { mode: 0o600 });
    run('initdb', [
      ...postgresArgs, '--username', databaseName, '--auth=scram-sha-256',
      '--encoding=UTF8', '--locale=C', '--pwfile', passwordFile,
    ]);
    rmSync(passwordFile);
    // PostgreSQL can inherit pg_ctl's output handles on Windows. The server
    // writes its own log so the launcher does not need to capture those handles.
    execFileSync('pg_ctl', [
      'start', ...postgresArgs, '-w', '-t', '30', '-l', join(directory, 'postgres.log'),
      '-o', `-h 127.0.0.1 -p ${databasePort}`,
    ], { stdio: 'ignore', windowsHide: true });
    run('createdb', [
      '--no-password', '--host=127.0.0.1', `--port=${databasePort}`, `--username=${databaseName}`, databaseName,
    ], { env: { ...process.env, PGPASSWORD: password } });

    process.env.DATABASE_URL = `postgresql://${databaseName}:${password}@127.0.0.1:${databasePort}/${databaseName}?schema=public`;
    process.env.NODE_ENV = 'production';
    run(process.execPath, [require.resolve('prisma'), 'migrate', 'deploy'], { cwd: backend });
    return await benchmark();
  } finally {
    if (existsSync(join(dataDirectory, 'postmaster.pid'))) {
      run('pg_ctl', ['stop', ...postgresArgs, '-m', 'fast', '-w', '-t', '30']);
    }
    if (dirname(realpathSync(directory)) !== cache) throw new Error('Unexpected benchmark directory.');
    rmSync(directory, { recursive: true });
  }
}

function buildFixtures() {
  let state = seed;
  function draw(size) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * size);
  }

  const id = (prefix, index) => `${prefix}0000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`;
  const customers = Array.from({ length: 40 }, (_, index) => ({
    id: id('a', index), email: `customer-${index + 1}@benchmark.test`, role: UserRole.CUSTOMER,
    passwordHash: 'benchmark-session-only',
  }));
  const operator = {
    id: id('a', customers.length), email: 'operator@benchmark.test', role: UserRole.OPERATOR,
    passwordHash: 'benchmark-session-only',
  };
  const menu = [
    'Iced Americano', 'Iced Latte', 'Cappuccino', 'Thai Milk Tea', 'Matcha Latte', 'Lemon Tea',
    'Iced Cocoa', 'Orange Juice', 'Chicken Sandwich', 'Tuna Sandwich', 'Egg Toast', 'Butter Croissant',
    'Banana Muffin', 'Chocolate Brownie', 'Yogurt Cup', 'Fruit Bowl',
  ].map((name, index) => ({ id: id('b', index), name, priceSatang: 4500 + (index % 9) * 500, stockQuantity: 50 }));

  const orders = [];
  const lines = [];
  const stateCounts = {};
  const monthCounts = {};
  for (let index = 0; index < 1000; index++) {
    const customer = index < 80 ? customers[0] : customers[1 + draw(customers.length - 1)];
    const day = draw(90);
    const date = new Date(Date.UTC(2026, 8, 1 + day));
    const localDate = date.toISOString().slice(0, 10);
    const createdAt = new Date(date.getTime() + draw(13 * 60 * 60) * 1000);
    // A UTC hour of 00:00–12:59 is a Bangkok placement time of 07:00–19:59.
    const lifecycle = draw(100);
    const status = lifecycle < 62 ? OrderStatus.COMPLETED
      : lifecycle < 72 ? OrderStatus.PENDING
      : lifecycle < 82 ? OrderStatus.CANCELLED
      : lifecycle < 89 ? OrderStatus.ACCEPTED
      : lifecycle < 95 ? OrderStatus.PREPARING
      : OrderStatus.READY;
    const paymentChance = { COMPLETED: 80, ACCEPTED: 25, PREPARING: 35, READY: 50 }[status] ?? 0;
    const paymentStatus = draw(100) < paymentChance ? PaymentStatus.PAID_SIMULATED : PaymentStatus.UNPAID;
    const orderId = id('c', index);
    const orderLines = [];
    const firstItem = draw(menu.length);
    const lineCount = 1 + draw(4);
    for (let offset = 0; offset < lineCount; offset++) {
      const product = menu[(firstItem + offset) % menu.length];
      const unitPriceSatang = product.priceSatang + (draw(3) - 1) * 500;
      const quantity = 1 + draw(3);
      orderLines.push({ orderId, menuItemId: product.id, unitPriceSatang, quantity, lineTotalSatang: unitPriceSatang * quantity });
    }
    const estimatedReadyAt = paymentChance ? new Date(createdAt.getTime() + (10 + draw(21)) * 60_000) : null;
    const statePair = `${status}/${paymentStatus}`;
    stateCounts[statePair] = (stateCounts[statePair] ?? 0) + 1;
    const month = localDate.slice(0, 7);
    monthCounts[month] = (monthCounts[month] ?? 0) + 1;
    orders.push({
      localDate, id: orderId, customerId: customer.id, status, paymentStatus, createdAt, estimatedReadyAt,
      totalSatang: orderLines.reduce((sum, line) => sum + line.lineTotalSatang, 0),
    });
    lines.push(...orderLines);
  }
  orders.sort((left, right) => right.createdAt - left.createdAt || right.id.localeCompare(left.id, 'en'));
  return { customers, operator, menu, orders, lines, stateCounts, monthCounts };
}

async function createSession(prisma, userId, cookieName) {
  const token = randomBytes(32).toString('hex');
  await prisma.session.create({ data: {
    userId, tokenHash: createHash('sha256').update(token).digest('hex'), expiresAt: new Date(Date.now() + 3_600_000),
  } });
  return `${cookieName}=${token}`;
}

function scenarios(fixtures, customerCookie, operatorCookie) {
  const { customers, orders, lines } = fixtures;
  const customerOrders = orders.filter((order) => order.customerId === customers[0].id);
  const operatorPath = '/api/v1/operator/orders';
  const november = 'from=2026-11-01&through=2026-11-29';
  const isCompletedAndPaid = (order) => order.status === OrderStatus.COMPLETED && order.paymentStatus === PaymentStatus.PAID_SIMULATED;
  const list = (name, path, cookie, expected) => ({
    name, path, cookie, expected: { orders: expected.length },
    validate: (body) => Array.isArray(body?.data) && body.data.length === expected.length &&
      body.data.every((order, index) => order.id === expected[index].id),
  });
  const report = (name, from, through) => {
    const eligible = orders.filter((order) => isCompletedAndPaid(order) && order.localDate >= from && order.localDate <= through);
    const ids = new Set(eligible.map((order) => order.id));
    const eligibleLines = lines.filter((line) => ids.has(line.orderId));
    const amount = eligibleLines.reduce((sum, line) => sum + line.lineTotalSatang, 0);
    const products = new Set(eligibleLines.map((line) => line.menuItemId)).size;
    return {
      name, path: `/api/v1/operator/reports/sales?from=${from}&through=${through}`, cookie: operatorCookie,
      expected: { orders: eligible.length, salesTotalSatang: amount, products },
      validate: (body) => body?.data?.from === from && body.data.through === through &&
        body.data.timeZone === 'Asia/Bangkok' && body.data.dateField === 'createdAt' &&
        body.data.completedOrderCount === eligible.length && body.data.salesTotalSatang === amount &&
        Array.isArray(body.data.products) && body.data.products.length === products,
    };
  };
  const exactId = 'c0000000-0000-4000-8000-000000000001';
  return [
    list('Customer unfiltered', '/api/v1/orders', customerCookie, customerOrders),
    list('Customer filtered', `/api/v1/orders?status=COMPLETED&${november}`, customerCookie,
      customerOrders.filter((order) => order.status === OrderStatus.COMPLETED && order.localDate >= '2026-11-01')),
    list('Operator unfiltered', operatorPath, operatorCookie, orders),
    list('Operator filtered', `${operatorPath}?status=COMPLETED&paymentStatus=PAID_SIMULATED&${november}`,
      operatorCookie, orders.filter((order) => isCompletedAndPaid(order) && order.localDate >= '2026-11-01')),
    list('Operator exact ID', `${operatorPath}?orderId=${exactId}`, operatorCookie, orders.filter((order) => order.id === exactId)),
    report('Sales report 7 days', '2026-11-23', '2026-11-29'),
    report('Sales report 90 days', '2026-09-01', '2026-11-29'),
  ];
}

async function sample(baseUrl, scenario) {
  const start = performance.now();
  let response;
  let body;
  try {
    response = await fetch(baseUrl + scenario.path, {
      headers: { Cookie: scenario.cookie }, signal: AbortSignal.timeout(15_000),
    });
    body = await response.text();
  } catch (error) {
    return { error: error.name };
  }
  const elapsed = performance.now() - start;
  if (response.status !== 200) return { error: `HTTP ${response.status}` };
  try {
    if (!scenario.validate(JSON.parse(body))) return { error: 'Unexpected response' };
  } catch {
    return { error: 'Invalid response body' };
  }
  return { elapsed };
}

async function sampleSequentially(baseUrl, scenario, count) {
  const start = performance.now();
  const successes = [];
  const errors = {};
  for (let index = 0; index < count; index++) {
    const result = await sample(baseUrl, scenario);
    if (result.error) errors[result.error] = (errors[result.error] ?? 0) + 1;
    else successes.push(result.elapsed);
  }
  successes.sort((left, right) => left - right);
  const withinTarget = successes.filter((elapsed) => elapsed <= thresholdMs).length;
  const percent = successes.length ? 100 * withinTarget / successes.length : null;
  return {
    attempts: count,
    successes: successes.length,
    failures: count - successes.length,
    errors,
    elapsedMs: Math.round(performance.now() - start),
    p95Ms: successes.length ? Number(successes[Math.ceil(0.95 * successes.length) - 1].toFixed(2)) : null,
    withinTarget,
    percent,
    nfr05: percent !== null && percent >= thresholdPercent ? 'PASS' : 'FAIL',
  };
}

async function benchmark() {
  const { app } = await import('../dist/app.js');
  const { prisma } = await import('../dist/lib/prisma.js');
  const { SESSION_COOKIE_NAME } = await import('../dist/middleware/auth.js');
  const fixtures = buildFixtures();
  const { customers, operator, menu, orders, lines, stateCounts, monthCounts } = fixtures;
  let server;
  try {
    await prisma.$transaction([
      prisma.user.createMany({ data: [...customers, operator] }),
      prisma.menuItem.createMany({ data: menu }),
      prisma.order.createMany({ data: orders.map(({ localDate, ...order }) => order) }),
      prisma.orderItem.createMany({ data: lines }),
    ]);
    await prisma.$executeRaw`ANALYZE`;
    const [database] = await prisma.$queryRaw`SELECT current_database() AS name, version() AS version`;
    const customerCookie = await createSession(prisma, customers[0].id, SESSION_COOKIE_NAME);
    const operatorCookie = await createSession(prisma, operator.id, SESSION_COOKIE_NAME);
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const operations = scenarios(fixtures, customerCookie, operatorCookie);
    const warmups = [];
    for (const operation of operations) warmups.push(await sampleSequentially(baseUrl, operation, warmupCount));
    const results = [];
    for (const [index, operation] of operations.entries()) {
      results.push({
        operation: operation.name, path: operation.path, expected: operation.expected, warmup: warmups[index],
        ...await sampleSequentially(baseUrl, operation, requestCount),
      });
    }
    const ownerCounts = customers.map(({ id }) => orders.filter((order) => order.customerId === id).length);
    console.log(JSON.stringify({
      commit: run('git', ['rev-parse', 'HEAD'], { cwd: root }),
      dirtyWorktree: Boolean(run('git', ['status', '--porcelain'], { cwd: root })),
      environment: {
        os: `${os.version()} (${os.release()})`, cpu: os.cpus()[0].model, logicalCpus: os.cpus().length,
        ramGiB: Math.round(os.totalmem() / 1024 ** 3), node: process.version, database,
      },
      dataset: {
        seed, orders: orders.length, lines: lines.length, customers: customers.length, operators: 1, products: menu.length,
        measuredCustomerOrders: ownerCounts[0], otherCustomerOrderRange: [Math.min(...ownerCounts.slice(1)), Math.max(...ownerCounts.slice(1))],
        monthCounts, stateCounts, activePlacementDates: new Set(orders.map((order) => order.localDate)).size,
      },
      warmupRequestsPerOperation: warmupCount,
      measurementRequestsPerOperation: requestCount,
      thresholdMs,
      thresholdPercent,
      results,
    }, null, 2));
    return results.every((result) => result.nfr05 === 'PASS' && !result.failures && !result.warmup.failures);
  } finally {
    if (server?.listening) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await prisma.$disconnect();
  }
}

if (!existsSync(join(backend, 'dist', 'app.js'))) throw new Error('Run npm run build before benchmarking.');
if (!await withDisposableDatabase(benchmark)) process.exitCode = 1;
