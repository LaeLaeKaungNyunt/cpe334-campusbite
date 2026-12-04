import { useId, useState, type FormEvent } from 'react';
import { orderStatuses, type OrderFilters } from './ordersApi';
import { dateRangeError } from './orderDates';

const emptyFilters = { status: '', orderId: '', from: '', through: '', paymentStatus: '' };
const fullOrderId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function OrderFilterForm({ onApply, showPaymentStatus = false }: {
  onApply: (filters: OrderFilters, paymentStatus?: string) => void;
  showPaymentStatus?: boolean;
}) {
  const [draft, setDraft] = useState(emptyFilters);
  const [error, setError] = useState<{ field: 'orderId' | 'dates'; message: string }>();
  const errorId = useId();

  function change(field: keyof typeof emptyFilters, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
    setError(undefined);
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.orderId && (draft.orderId.length !== 36 || !fullOrderId.test(draft.orderId))) {
      setError({
        field: 'orderId',
        message: showPaymentStatus
          ? 'Enter the full order ID in UUID format. You can find it on the order card.'
          : 'Enter the full order ID in UUID format. You can find it on the order details page.',
      });
      return;
    }
    const message = dateRangeError(draft.from, draft.through, Boolean(event.currentTarget.querySelector('input[type="date"]:invalid')));
    if (message) {
      setError({ field: 'dates', message });
      return;
    }
    const { paymentStatus, ...filters } = draft;
    setError(undefined);
    onApply(filters, paymentStatus);
  }

  return (
    <form className="order-panel order-filters" aria-label="Filter orders" noValidate onSubmit={apply}>
      <label>Status
        <select value={draft.status} onChange={(event) => change('status', event.target.value)}>
          <option value="">All statuses</option>
          {orderStatuses.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
      </label>
      <label>Full order ID
        <input type="text" value={draft.orderId} onChange={(event) => change('orderId', event.target.value)}
          autoComplete="off" spellCheck={false} aria-invalid={error?.field === 'orderId'}
          aria-describedby={error?.field === 'orderId' ? errorId : undefined} />
      </label>
      {showPaymentStatus && (
        <label>Payment status
          <select value={draft.paymentStatus} onChange={(event) => change('paymentStatus', event.target.value)}>
            <option value="">All payment statuses</option>
            <option value="UNPAID">Unpaid</option>
            <option value="PAID_SIMULATED">Paid (simulated)</option>
          </select>
        </label>
      )}
      <label>From
        <input type="date" value={draft.from} onChange={(event) => change('from', event.target.value)}
          aria-invalid={error?.field === 'dates'} aria-describedby={error?.field === 'dates' ? errorId : undefined} />
      </label>
      <label>Through
        <input type="date" value={draft.through} onChange={(event) => change('through', event.target.value)}
          aria-invalid={error?.field === 'dates'} aria-describedby={error?.field === 'dates' ? errorId : undefined} />
      </label>
      <p className="order-filter-note">Placement dates use Asia/Bangkok.</p>
      {error && <div className="order-error" id={errorId} role="alert">{error.message}</div>}
      <div className="order-actions">
        <button className="btn btn-outline" type="button" onClick={() => {
          setDraft(emptyFilters);
          setError(undefined);
          onApply({});
        }}>Clear</button>
        <button className="btn btn-primary" type="submit">Apply</button>
      </div>
    </form>
  );
}
