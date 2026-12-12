import { OrderStatus, PaymentStatus, UserRole, type Prisma } from '@prisma/client';
import { parseBangkokDateRange } from './bangkokDates.js';

const FULL_ORDER_ID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CUSTOMER_ORDER_FILTERS = new Set(['status', 'orderId', 'from', 'through']);
const OPERATOR_ORDER_FILTERS = new Set([...CUSTOMER_ORDER_FILTERS, 'paymentStatus']);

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
  const dateRange = parseBangkokDateRange(query.get('from'), query.get('through'));
  if (
    (orderId !== null && (orderId.length !== 36 || !FULL_ORDER_ID_REGEX.test(orderId))) ||
    (status !== null && !validStatus) ||
    (paymentStatus !== null && !validPaymentStatus) ||
    dateRange === null
  ) return null;

  return {
    id: orderId?.toLowerCase(),
    status: validStatus,
    paymentStatus: validPaymentStatus,
    createdAt: dateRange.start || dateRange.endExclusive ? { gte: dateRange.start, lt: dateRange.endExclusive } : undefined,
  };
}
