import { OrderStatus, PaymentStatus, UserRole, type Prisma } from '@prisma/client';

const FULL_ORDER_ID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CUSTOMER_ORDER_FILTERS = new Set(['status', 'orderId', 'from', 'through']);
const OPERATOR_ORDER_FILTERS = new Set([...CUSTOMER_ORDER_FILTERS, 'paymentStatus']);
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;
const bangkokClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Bangkok', hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit',
});

function bangkokDateStart(value: string | null, daysAfter = 0): Date | null | undefined {
  if (value === null) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return null;

  const utcMidnight = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(utcMidnight.getTime()) || utcMidnight.toISOString().slice(0, 10) !== value) return null;

  // The preceding UTC noon is on the preceding Bangkok evening. Advance its
  // local clock to the day boundary using Bangkok's offset on that evening.
  const previousEvening = utcMidnight.getTime() + (daysAfter - 0.5) * MILLISECONDS_PER_DAY;
  const [hours, minutes, seconds] = bangkokClock.format(previousEvening).split(':').map(Number);
  const elapsedMilliseconds = ((hours * 60 + minutes) * 60 + seconds) * 1000;
  return new Date(previousEvening + MILLISECONDS_PER_DAY - elapsedMilliseconds);
}

export function parseOrderListFilters(originalUrl: string, role: UserRole): Prisma.OrderWhereInput | null {
  // Read the original query so Express cannot drop keys or fold bracket syntax.
  const queryStart = originalUrl.indexOf('?');
  const query = new URLSearchParams(queryStart === -1 ? '' : originalUrl.slice(queryStart));
  const allowedFilters = role === UserRole.OPERATOR ? OPERATOR_ORDER_FILTERS : CUSTOMER_ORDER_FILTERS;
  if ([...query.keys()].some((key) => !allowedFilters.has(key) || query.getAll(key).length > 1)) return null;

  const orderId = query.get('orderId');
  const status = query.get('status');
  const paymentStatus = query.get('paymentStatus');
  const validStatus = Object.values(OrderStatus).find((value) => value === status);
  const validPaymentStatus = Object.values(PaymentStatus).find((value) => value === paymentStatus);
  const from = bangkokDateStart(query.get('from'));
  const throughExclusive = bangkokDateStart(query.get('through'), 1);
  if (
    (orderId !== null && (orderId.length !== 36 || !FULL_ORDER_ID_REGEX.test(orderId))) ||
    (status !== null && !validStatus) ||
    (paymentStatus !== null && !validPaymentStatus) ||
    from === null || throughExclusive === null ||
    (from && throughExclusive && from >= throughExclusive)
  ) return null;

  return {
    id: orderId?.toLowerCase(),
    status: validStatus,
    paymentStatus: validPaymentStatus,
    createdAt: from || throughExclusive ? { gte: from, lt: throughExclusive } : undefined,
  };
}
