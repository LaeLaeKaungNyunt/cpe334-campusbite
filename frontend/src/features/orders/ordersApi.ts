export interface OrderItem {
  id: string;
  menuItemId: string;
  quantity: number;
  unitPriceSatang: number;
  lineTotalSatang: number;
  menuItem?: { name: string };
}

export interface CustomerOrder {
  id: string;
  status: string;
  paymentStatus: string;
  totalSatang: number;
  estimatedReadyAt: string | null;
  createdAt: string;
  items: OrderItem[];
}

export const orderStatuses = ['PENDING', 'ACCEPTED', 'PREPARING', 'READY', 'COMPLETED', 'CANCELLED'] as const;

export interface OrderFilters {
  status?: string;
  orderId?: string;
  from?: string;
  through?: string;
}

interface ApiError {
  error?: { code?: string; message?: string };
}

async function readResponse<T>(response: Response): Promise<T> {
  const body = (await response.json()) as T & ApiError;
  if (!response.ok) {
    throw new Error(body.error?.message || `Request failed (HTTP ${response.status}).`);
  }
  return body;
}

export async function fetchCurrentUser() {
  const response = await fetch('/api/v1/auth/me', { credentials: 'include' });
  if (response.status === 401) return null;
  const result = await readResponse<{ data: { id: string; email: string; role: 'CUSTOMER' | 'OPERATOR' } }>(response);
  return result.data;
}

export async function submitOrder(items: Array<{ menuItemId: string; quantity: number }>) {
  const response = await fetch('/api/v1/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ items }),
  });
  const result = await readResponse<{ data: CustomerOrder }>(response);
  return result.data;
}

export function orderFilterQuery(filters: OrderFilters) {
  const query = new URLSearchParams();
  if (filters.status) query.set('status', filters.status);
  if (filters.orderId) query.set('orderId', filters.orderId);
  if (filters.from) query.set('from', filters.from);
  if (filters.through) query.set('through', filters.through);
  return query;
}

export async function fetchOrders(filters: OrderFilters = {}, signal?: AbortSignal) {
  const query = orderFilterQuery(filters);
  const url = query.size ? `/api/v1/orders?${query}` : '/api/v1/orders';
  const response = await fetch(url, { credentials: 'include', signal });
  if (!response.ok) {
    switch (response.status) {
      case 400: throw new Error('Check the order filters and try again.');
      case 401: throw new Error('Sign in again to view your orders.');
      case 403: throw new Error('Order history is available to Customer accounts.');
      default: throw new Error('An unexpected internal server error occurred');
    }
  }
  const result: { data: CustomerOrder[] } = await response.json();
  return result.data;
}

export async function fetchOrder(id: string) {
  const response = await fetch(`/api/v1/orders/${encodeURIComponent(id)}`, { credentials: 'include' });
  const result = await readResponse<{ data: CustomerOrder }>(response);
  return result.data;
}

export async function cancelCustomerOrder(id: string): Promise<{ id: string; status: 'CANCELLED'; updatedAt: string }> {
  const response = await fetch(`/api/v1/orders/${encodeURIComponent(id)}/cancel`, {
    method: 'PATCH',
    credentials: 'include',
  });
  const result = await readResponse<{ data: { id: string; status: 'CANCELLED'; updatedAt: string } }>(response);
  return result.data;
}

export function readCart(): Record<string, number> {
  try {
    const parsed: unknown = JSON.parse(sessionStorage.getItem('campusbite-cart') || '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter(([, quantity]) => Number.isInteger(quantity) && (quantity as number) > 0)) as Record<string, number>;
  } catch {
    return {};
  }
}

export function saveCart(cart: Record<string, number>) {
  sessionStorage.setItem('campusbite-cart', JSON.stringify(cart));
}

export function formatOrderPrice(satang: number) {
  return `฿${(satang / 100).toFixed(2)}`;
}

const readyTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Bangkok',
});

export function formatEstimatedReadyTime(estimatedReadyAt: string) {
  return readyTimeFormatter.format(new Date(estimatedReadyAt));
}
