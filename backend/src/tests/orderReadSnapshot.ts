import { prisma } from '../lib/prisma.js';

export async function readOrderSnapshot(customerIds: string[], menuItemIds: string[]) {
  const [orders, menuItems] = await prisma.$transaction([
    prisma.order.findMany({
      where: { customerId: { in: customerIds } },
      orderBy: { id: 'asc' },
      include: { items: { orderBy: { id: 'asc' } } },
    }),
    prisma.menuItem.findMany({
      where: { id: { in: menuItemIds } },
      orderBy: { id: 'asc' },
    }),
  ]);
  return { orders, menuItems };
}
