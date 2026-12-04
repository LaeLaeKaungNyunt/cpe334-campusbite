import { OrderStatus, PaymentStatus } from '@prisma/client';
import { BANGKOK_TIME_ZONE, parseBangkokDateRange } from './bangkokDates.js';
import { prisma } from './prisma.js';

const MAX_REPORT_DAYS = 366;

interface SalesReportPeriod {
  from: string;
  through: string;
  start: Date;
  endExclusive: Date;
}

interface SalesReportRow {
  completedOrderCount: bigint;
  salesTotalSatang: string;
  products: {
    menuItemId: string;
    menuItemName: string;
    quantity: string;
    salesTotalSatang: string;
  }[];
}

export function parseSalesReportPeriod(originalUrl: string): SalesReportPeriod | null {
  const queryStart = originalUrl.indexOf('?');
  const query = new URLSearchParams(queryStart === -1 ? '' : originalUrl.slice(queryStart));
  const from = query.get('from');
  const through = query.get('through');
  // Exactly two entries with both named dates excludes duplicates and extra keys.
  if (query.size !== 2 || from === null || through === null) return null;

  const range = parseBangkokDateRange(from, through);
  if (!range?.start || !range.endExclusive || range.dayCount === undefined || range.dayCount > MAX_REPORT_DAYS) {
    return null;
  }
  return { from, through, start: range.start, endExclusive: range.endExclusive };
}

function toSafeInteger(value: bigint | string): number {
  const number = Number(value);
  if (!Number.isSafeInteger(number)) throw new RangeError('Sales report aggregate exceeds the JSON safe integer range.');
  return number;
}

export async function getSalesReport(period: SalesReportPeriod) {
  // A single statement reads all aggregates from the same PostgreSQL snapshot.
  // createdAt stores UTC in a timestamp without time zone.
  const [row] = await prisma.$queryRaw<SalesReportRow[]>`
    WITH eligible_orders AS (
      SELECT id
      FROM "Order"
      WHERE status = ${OrderStatus.COMPLETED}::"OrderStatus"
        AND "paymentStatus" = ${PaymentStatus.PAID_SIMULATED}::"PaymentStatus"
        AND "createdAt" >= (to_timestamp(${period.start.getTime() / 1000}) AT TIME ZONE 'UTC')
        AND "createdAt" < (to_timestamp(${period.endExclusive.getTime() / 1000}) AT TIME ZONE 'UTC')
    ), product_totals AS (
      SELECT item."menuItemId",
        SUM(item.quantity::numeric) AS quantity,
        SUM(item."lineTotalSatang"::numeric) AS "salesTotalSatang"
      FROM eligible_orders
      JOIN "OrderItem" AS item ON item."orderId" = eligible_orders.id
      GROUP BY item."menuItemId"
    )
    SELECT
      (SELECT COUNT(*) FROM eligible_orders) AS "completedOrderCount",
      COALESCE(SUM(product."salesTotalSatang"), 0)::text AS "salesTotalSatang",
      COALESCE(jsonb_agg(jsonb_build_object(
        'menuItemId', product."menuItemId",
        'menuItemName', menu.name,
        'quantity', product.quantity::text,
        'salesTotalSatang', product."salesTotalSatang"::text
      ) ORDER BY product.quantity DESC, product."menuItemId" ASC), '[]'::jsonb) AS products
    FROM product_totals AS product
    JOIN "MenuItem" AS menu ON menu.id = product."menuItemId"
  `;

  return {
    from: period.from,
    through: period.through,
    timeZone: BANGKOK_TIME_ZONE,
    dateField: 'createdAt',
    completedOrderCount: toSafeInteger(row.completedOrderCount),
    salesTotalSatang: toSafeInteger(row.salesTotalSatang),
    products: row.products.map((product) => ({
      menuItemId: product.menuItemId,
      menuItemName: product.menuItemName,
      quantity: toSafeInteger(product.quantity),
      salesTotalSatang: toSafeInteger(product.salesTotalSatang),
    })),
  };
}
