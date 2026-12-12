import { useEffect, useState, useCallback, useRef } from 'react';
import { OrderFilterForm } from '../orders/OrderFilterForm';
import { formatEstimatedReadyTime, type OrderFilters } from '../orders/ordersApi';
import { SalesSummary } from './SalesSummary';
import {
  fetchOperatorOrders,
  acceptOperatorOrder,
  cancelOperatorOrder,
  OperatorOrderError,
  recordSimulatedPayment,
  updateOperatorOrderStatus,
  type OperatorOrder,
  type OperatorOrderFilters,
} from './operatorApi';

interface AuthUser {
  id: string;
  email: string;
  role: 'CUSTOMER' | 'OPERATOR';
}

const prepTimeOptions = Array.from({ length: 12 }, (_, index) => (index + 1) * 5);
const payableStatuses: ReadonlySet<OperatorOrder['status']> = new Set(['ACCEPTED', 'PREPARING', 'READY', 'COMPLETED']);

export function OperatorOrdersPage() {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);

  const [orders, setOrders] = useState<OperatorOrder[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState('');
  const [filtered, setFiltered] = useState(false);
  const appliedFilters = useRef<OperatorOrderFilters>({});
  const listRequest = useRef<AbortController>();
  const [prepMinutesByOrder, setPrepMinutesByOrder] = useState<Record<string, number>>({});
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const acceptanceInFlight = useRef(false);
  const [confirmationMessage, setConfirmationMessage] = useState<string | null>(null);
  const [paymentRefreshRequired, setPaymentRefreshRequired] = useState(false);
  const [salesRevision, setSalesRevision] = useState(0);

  // Check current session
  useEffect(() => {
    let isMounted = true;
    async function checkSession() {
      try {
        const response = await fetch('/api/v1/auth/me', { credentials: 'include' });
        if (response.ok) {
          const result = await response.json();
          if (isMounted && result.data) {
            setCurrentUser(result.data);
          }
        } else {
          if (isMounted) setCurrentUser(null);
        }
      } catch {
        if (isMounted) setCurrentUser(null);
      } finally {
        if (isMounted) setAuthLoading(false);
      }
    }
    checkSession();
    return () => {
      isMounted = false;
    };
  }, []);

  const loadOrders = useCallback(async () => {
    listRequest.current?.abort();
    const controller = new AbortController();
    listRequest.current = controller;
    setLoading(true);
    setLoadError('');
    try {
      const data = await fetchOperatorOrders(appliedFilters.current, controller.signal);
      if (controller.signal.aborted) return;
      setOrders(data);
      setPaymentRefreshRequired(false);
    } catch {
      if (controller.signal.aborted) return;
      setLoadError('Could not load café orders. Refresh and try again.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  // Fetch orders once authenticated as OPERATOR
  useEffect(() => {
    if (!authLoading && currentUser?.role === 'OPERATOR') {
      void loadOrders();
    }
    return () => listRequest.current?.abort();
  }, [authLoading, currentUser, loadOrders]);

  function search(filters: OrderFilters, paymentStatus?: string) {
    appliedFilters.current = { ...filters, paymentStatus };
    setFiltered(Object.values(appliedFilters.current).some(Boolean));
    setOrders([]);
    setError(null);
    setConfirmationMessage(null);
    void loadOrders();
  }

  function reconcileOrder(update: Partial<OperatorOrder> & Pick<OperatorOrder, 'id'>) {
    const { status, paymentStatus } = appliedFilters.current;
    setOrders((current) => current.flatMap((order) => {
      if (order.id !== update.id) return [order];
      const updated = { ...order, ...update };
      return (status && updated.status !== status) || (paymentStatus && updated.paymentStatus !== paymentStatus)
        ? []
        : [updated];
    }));
    return loadOrders();
  }

  async function handleAccept(orderId: string, estimatedPrepMinutes: number) {
    if (loading || acceptanceInFlight.current || !prepTimeOptions.includes(estimatedPrepMinutes)) return;

    acceptanceInFlight.current = true;
    setAcceptingId(orderId);
    setConfirmationMessage(null);
    setError(null);

    try {
      const result = await acceptOperatorOrder(orderId, estimatedPrepMinutes);
      setConfirmationMessage(`Order #${orderId.slice(0, 8)} accepted successfully.`);
      await reconcileOrder(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to accept order.');
    } finally {
      acceptanceInFlight.current = false;
      setAcceptingId(null);
    }
  }

  async function handleCancel(orderId: string) {
    if (loading || acceptanceInFlight.current) return;
    acceptanceInFlight.current = true;
    setAcceptingId(orderId);
    setConfirmationMessage(null);
    setError(null);
    try {
      const result = await cancelOperatorOrder(orderId);
      setConfirmationMessage(`Order #${orderId.slice(0, 8)} cancelled.`);
      await reconcileOrder(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel order. Refresh the list and try again.');
    } finally {
      acceptanceInFlight.current = false;
      setAcceptingId(null);
    }
  }

  async function handleFulfillment(orderId: string, status: 'PREPARING' | 'READY' | 'COMPLETED') {
    if (loading || acceptanceInFlight.current) return;
    acceptanceInFlight.current = true;
    setAcceptingId(orderId);
    setConfirmationMessage(null);
    setError(null);
    try {
      const result = await updateOperatorOrderStatus(orderId, status);
      setConfirmationMessage(`Order #${orderId.slice(0, 8)} is now ${result.status}.`);
      if (result.status === 'COMPLETED') setSalesRevision((revision) => revision + 1);
      await reconcileOrder(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update order. Refresh the list and try again.');
    } finally {
      acceptanceInFlight.current = false;
      setAcceptingId(null);
    }
  }

  async function handlePayment(order: OperatorOrder) {
    if (loading || acceptanceInFlight.current || paymentRefreshRequired ||
        order.paymentStatus !== 'UNPAID' || !payableStatuses.has(order.status)) return;

    acceptanceInFlight.current = true;
    setAcceptingId(order.id);
    setConfirmationMessage(null);
    setError(null);
    try {
      const result = await recordSimulatedPayment(order.id);
      setConfirmationMessage(`Simulated payment recorded for order #${order.id.slice(0, 8)}.`);
      setSalesRevision((revision) => revision + 1);
      await reconcileOrder(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to record simulated payment.';
      setError(message);
      if (err instanceof OperatorOrderError && err.status === 409) {
        setPaymentRefreshRequired(true);
        setSalesRevision((revision) => revision + 1);
        await loadOrders();
      }
    } finally {
      acceptanceInFlight.current = false;
      setAcceptingId(null);
    }
  }

  async function handleLogout() {
    try {
      await fetch('/api/v1/auth/logout', {
        method: 'POST',
        credentials: 'include',
      });
    } finally {
      window.location.href = '/';
    }
  }

  const pendingCount = orders.filter((o) => o.status === 'PENDING').length;
  const acceptedCount = orders.filter((o) => o.status === 'ACCEPTED').length;
  const orderControlsDisabled = loading || acceptingId !== null;

  return (
    <div className="site-shell">
      <header className="site-header">
        <div className="site-header-inner">
          <a className="brand" href="/" aria-label="CampusBite home">
            <span className="logo-badge">CB</span>
            <span>
              <span className="brand-name">CampusBite</span>
              <span className="tagline">Staff Operations Portal</span>
            </span>
          </a>
          <nav aria-label="Main navigation" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <a className="nav-link" href="/menu">
              Menu
            </a>
            <a className="nav-link nav-link-active" href="/operator/orders" aria-current="page">
              Operator Orders
            </a>
            {currentUser && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginLeft: '0.5rem' }}>
                <span className="user-badge">
                  <span>{currentUser.email}</span>
                  <span className={`role-badge role-${currentUser.role.toLowerCase()}`}>{currentUser.role}</span>
                </span>
                <button type="button" className="btn btn-outline btn-sm" onClick={handleLogout}>
                  Sign Out
                </button>
              </div>
            )}
          </nav>
        </div>
      </header>

      <main className="menu-page" style={{ maxWidth: '960px' }}>
        <section className="menu-intro" aria-labelledby="operator-title" style={{ marginBottom: '1.5rem' }}>
          <p className="eyebrow">Café Operations · Sprint 1</p>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <h1 id="operator-title" style={{ fontSize: '1.75rem', color: '#2d3748' }}>
                Operator Order Management
              </h1>
              <p style={{ color: '#718096', marginTop: '0.25rem' }}>
                Incoming orders for the campus café. Inspect line items and accept pending orders.
              </p>
            </div>
            {currentUser?.role === 'OPERATOR' && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setError(null);
                  void loadOrders();
                }}
                disabled={orderControlsDisabled}
              >
                {loading ? 'Refreshing...' : '↻ Refresh Orders'}
              </button>
            )}
          </div>
        </section>

        {/* Auth checking state */}
        {authLoading && (
          <p className="menu-message" role="status">
            Checking operator session…
          </p>
        )}

        {/* Anonymous state */}
        {!authLoading && !currentUser && (
          <section className="card" style={{ textAlign: 'center', padding: '2.5rem 1.5rem' }}>
            <h2 className="card-title">Sign In Required</h2>
            <p style={{ color: '#4a5568', marginBottom: '1.25rem' }}>
              You must be signed in with an authorized Operator account to access café order management.
            </p>
            <a href="/login" className="btn btn-primary">
              Sign In to CampusBite
            </a>
          </section>
        )}

        {/* Forbidden CUSTOMER state */}
        {!authLoading && currentUser && currentUser.role !== 'OPERATOR' && (
          <section className="card" style={{ borderLeft: '4px solid #e53e3e', padding: '2rem' }}>
            <h2 className="card-title" style={{ color: '#c53030' }}>
              Access Forbidden (HTTP 403)
            </h2>
            <p style={{ color: '#4a5568', marginBottom: '1rem' }}>
              Your account (<strong>{currentUser.email}</strong>) has the <strong>CUSTOMER</strong> role.
              Order management is restricted exclusively to café staff operators.
            </p>
            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <a href="/menu" className="btn btn-primary">
                Browse Customer Menu
              </a>
              <button type="button" className="btn btn-outline" onClick={handleLogout}>
                Sign Out
              </button>
            </div>
          </section>
        )}

        {/* OPERATOR Authenticated View */}
        {!authLoading && currentUser?.role === 'OPERATOR' && (
          <>
            <SalesSummary revision={salesRevision} />
            <OrderFilterForm onApply={search} showPaymentStatus />
            {/* Feedback Banners */}
            {confirmationMessage && (
              <div
                style={{
                  backgroundColor: '#def7ec',
                  border: '1px solid #31c48d',
                  color: '#03543f',
                  padding: '0.75rem 1rem',
                  borderRadius: '6px',
                  marginBottom: '1rem',
                  fontSize: '0.9rem',
                }}
                role="status"
              >
                ✓ {confirmationMessage}
              </div>
            )}

            {error && (
              <div className="form-error" style={{ marginBottom: '1rem' }} role="alert">
                ⚠ {error}
              </div>
            )}
            {loadError && <p className="form-error" role="alert">{loadError}</p>}

            {/* Metrics Counters */}
            {!loading && !loadError && <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: '1rem',
                marginBottom: '1.5rem',
              }}
            >
              <div className="card" style={{ margin: 0, padding: '1rem' }}>
                <span style={{ fontSize: '0.8rem', color: '#718096', textTransform: 'uppercase', fontWeight: 600 }}>
                  {filtered ? 'Matching orders' : 'Total Orders'}
                </span>
                <p style={{ fontSize: '1.75rem', fontWeight: 700, color: '#2d3748', margin: '0.25rem 0 0' }}>
                  {orders.length}
                </p>
              </div>

              <div className="card" style={{ margin: 0, padding: '1rem', borderLeft: '4px solid #dd6b20' }}>
                <span style={{ fontSize: '0.8rem', color: '#dd6b20', textTransform: 'uppercase', fontWeight: 600 }}>
                  Pending Acceptance
                </span>
                <p style={{ fontSize: '1.75rem', fontWeight: 700, color: '#c05621', margin: '0.25rem 0 0' }}>
                  {pendingCount}
                </p>
              </div>

              <div className="card" style={{ margin: 0, padding: '1rem', borderLeft: '4px solid #319795' }}>
                <span style={{ fontSize: '0.8rem', color: '#319795', textTransform: 'uppercase', fontWeight: 600 }}>
                  Accepted
                </span>
                <p style={{ fontSize: '1.75rem', fontWeight: 700, color: '#234e52', margin: '0.25rem 0 0' }}>
                  {acceptedCount}
                </p>
              </div>
            </div>}

            {/* Orders Feed */}
            {loading && (
              <p className="menu-message" role="status">
                Loading incoming café orders…
              </p>
            )}
            {!loading && !loadError && orders.length === 0 && (
              <section className="card" style={{ textAlign: 'center', padding: '3rem 1.5rem' }}>
                <p role="status">{filtered ? 'No orders match your filters.' : 'No orders have been placed yet.'}</p>
              </section>
            )}
            {orders.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {orders.map((order) => {
                  const isPending = order.status === 'PENDING';
                  const isAccepted = order.status === 'ACCEPTED';
                  const isPreparing = order.status === 'PREPARING';
                  const isReady = order.status === 'READY';
                  const isUnpaid = order.paymentStatus === 'UNPAID';
                  const isSubmitting = acceptingId === order.id;
                  const estimatedPrepMinutes = prepMinutesByOrder[order.id] ?? 0;

                  return (
                    <article
                      key={order.id}
                      className="card"
                      style={{
                        margin: 0,
                        borderLeft: isPending ? '4px solid #dd6b20' : isAccepted ? '4px solid #319795' : '4px solid #cbd5e0',
                      }}
                    >
                      {/* Order Header */}
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          flexWrap: 'wrap',
                          gap: '0.75rem',
                          borderBottom: '1px solid #edf2f7',
                          paddingBottom: '0.75rem',
                          marginBottom: '0.75rem',
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <span style={{ fontWeight: 700, color: '#2d3748', fontSize: '1.05rem' }}>
                              Order #{order.id.slice(0, 8)}
                            </span>
                            <span
                              style={{
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                textTransform: 'uppercase',
                                padding: '0.2rem 0.55rem',
                                borderRadius: '4px',
                                backgroundColor: isPending ? '#feebc8' : isAccepted ? '#c6f6d5' : '#edf2f7',
                                color: isPending ? '#7b341e' : isAccepted ? '#22543d' : '#4a5568',
                              }}
                            >
                              {order.status}
                            </span>
                          </div>
                          <p className="operator-order-id">Full order ID <code>{order.id}</code></p>
                          <p style={{ fontSize: '0.825rem', color: '#718096', marginTop: '0.2rem' }}>
                            Customer: <strong>{order.customer?.email ?? order.customerId}</strong> ·{' '}
                            {new Date(order.createdAt).toLocaleString()}
                          </p>
                          <p style={{ fontSize: '0.85rem', color: '#4a5568' }}>
                            Payment: <strong>{isUnpaid ? 'Unpaid' : 'Paid (simulated)'}</strong>
                          </p>
                        </div>

                        <div style={{ textAlign: 'right' }}>
                          <span style={{ fontSize: '0.75rem', color: '#718096', textTransform: 'uppercase' }}>
                            Total Due
                          </span>
                          <p style={{ fontSize: '1.25rem', fontWeight: 750, color: '#2d3748' }}>
                            ฿{(order.totalSatang / 100).toFixed(2)}
                          </p>
                        </div>
                      </div>

                      {/* Line Items List */}
                      <div style={{ marginBottom: '1rem' }}>
                        <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#718096', textTransform: 'uppercase' }}>
                          Items ({order.items.length})
                        </span>
                        <ul style={{ listStyle: 'none', padding: 0, marginTop: '0.35rem' }}>
                          {order.items.map((item) => (
                            <li
                              key={item.id}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                fontSize: '0.9rem',
                                padding: '0.25rem 0',
                                color: '#4a5568',
                              }}
                            >
                              <span>
                                <strong>{item.quantity}×</strong> {item.menuItem?.name ?? item.menuItemId}
                              </span>
                              <span>฿{(item.lineTotalSatang / 100).toFixed(2)}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {/* Action Bar */}
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'flex-end',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '0.75rem',
                          borderTop: '1px solid #edf2f7',
                          paddingTop: '0.75rem',
                        }}
                      >
                        {isPending && (
                          <>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', color: '#4a5568' }}>
                              Estimated preparation time
                              <select
                                value={estimatedPrepMinutes || ''}
                                disabled={orderControlsDisabled}
                                onChange={(event) => {
                                  const minutes = Number(event.currentTarget.value);
                                  setPrepMinutesByOrder((prev) => ({ ...prev, [order.id]: minutes }));
                                }}
                              >
                                <option value="" disabled>Select minutes</option>
                                {prepTimeOptions.map((minutes) => (
                                  <option key={minutes} value={minutes}>{minutes} min</option>
                                ))}
                              </select>
                            </label>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => handleAccept(order.id, estimatedPrepMinutes)}
                              disabled={orderControlsDisabled || !prepTimeOptions.includes(estimatedPrepMinutes)}
                            >
                              {isSubmitting ? 'Accepting…' : 'Accept Order'}
                            </button>
                            <button type="button" className="btn btn-outline btn-sm" onClick={() => handleCancel(order.id)} disabled={orderControlsDisabled}>
                              {isSubmitting ? 'Updating…' : 'Cancel order'}
                            </button>
                          </>
                        )}
                        {isAccepted && (
                          <span style={{ color: '#276749', fontSize: '0.85rem', fontWeight: 600 }}>
                            ✓ Accepted &amp; In Kitchen
                          </span>
                        )}
                        {(isAccepted || isPreparing) && order.estimatedReadyAt && (
                          <span style={{ color: '#4a5568', fontSize: '0.85rem' }}>
                            Estimated ready: <time dateTime={order.estimatedReadyAt}>{formatEstimatedReadyTime(order.estimatedReadyAt)}</time>
                          </span>
                        )}
                        {isAccepted && <button type="button" className="btn btn-primary btn-sm" onClick={() => handleFulfillment(order.id, 'PREPARING')} disabled={orderControlsDisabled}>{isSubmitting ? 'Updating…' : 'Start preparation'}</button>}
                        {isPreparing && <button type="button" className="btn btn-primary btn-sm" onClick={() => handleFulfillment(order.id, 'READY')} disabled={orderControlsDisabled}>{isSubmitting ? 'Updating…' : 'Mark ready'}</button>}
                        {isReady && <button type="button" className="btn btn-primary btn-sm" onClick={() => handleFulfillment(order.id, 'COMPLETED')} disabled={orderControlsDisabled}>{isSubmitting ? 'Updating…' : 'Complete order'}</button>}
                        {isUnpaid && payableStatuses.has(order.status) && (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => handlePayment(order)}
                            disabled={orderControlsDisabled || paymentRefreshRequired}
                          >
                            Mark paid (simulated)
                          </button>
                        )}
                        {!isPending && !isAccepted && !isPreparing && !isReady && (
                          <span style={{ color: '#718096', fontSize: '0.85rem' }}>
                            Status: {order.status}
                          </span>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </main>

      <footer className="site-footer">
        <span>CampusBite · Staff Operations</span>
        <span>Theme 4 — Campus Food Pre-Ordering and Pickup Management System</span>
      </footer>
    </div>
  );
}
