import { useEffect, useRef, useState, type FormEvent } from 'react';
import { dateRangeError } from '../orders/orderDates';
import { fetchSalesReport, type SalesReport } from './operatorApi';

const wholeBaht = new Intl.NumberFormat('en-GB');

function formatSalesAmount(satang: number) {
  const fraction = String(satang % 100).padStart(2, '0');
  return `${wholeBaht.format(Math.floor(satang / 100))}.${fraction} THB`;
}

export function SalesSummary({ revision }: { revision: number }) {
  const [from, setFrom] = useState('');
  const [through, setThrough] = useState('');
  const [result, setResult] = useState<{ data: SalesReport; revision: number }>();
  const [validationError, setValidationError] = useState('');
  const [requestError, setRequestError] = useState('');
  const [loading, setLoading] = useState(false);
  const reportRequest = useRef<AbortController>();
  const report = result?.revision === revision ? result.data : undefined;

  useEffect(() => () => reportRequest.current?.abort(), []);

  function resetResult() {
    reportRequest.current?.abort();
    setResult(undefined);
    setLoading(false);
    setValidationError('');
    setRequestError('');
  }

  async function viewSummary(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    resetResult();
    const error = dateRangeError(from, through, Boolean(event.currentTarget.querySelector('input:invalid')), 366);
    if (error) {
      setValidationError(error);
      return;
    }

    const controller = new AbortController();
    reportRequest.current = controller;
    setLoading(true);
    try {
      const data = await fetchSalesReport(from, through, controller.signal);
      if (!controller.signal.aborted) setResult({ data, revision });
    } catch {
      if (!controller.signal.aborted) setRequestError('Could not load the sales summary. Please try again.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  return (
    <section className="order-panel sales-summary" aria-labelledby="sales-summary-title">
      <h2 id="sales-summary-title">Sales summary</h2>
      <p>Completed and simulated-paid orders placed during the selected period.</p>
      <form className="order-filters" aria-label="Sales period" onSubmit={viewSummary} noValidate>
        <label>Order placed from
          <input required type="date" value={from} onChange={(event) => {
            setFrom(event.target.value);
            resetResult();
          }} aria-invalid={Boolean(validationError)} aria-describedby={validationError ? 'sales-period-error' : undefined} />
        </label>
        <label>Order placed through
          <input required type="date" value={through} onChange={(event) => {
            setThrough(event.target.value);
            resetResult();
          }} aria-invalid={Boolean(validationError)} aria-describedby={validationError ? 'sales-period-error' : undefined} />
        </label>
        {validationError && <p className="order-error" id="sales-period-error" role="alert">{validationError}</p>}
        <div className="order-actions"><button className="btn btn-primary" type="submit">View summary</button></div>
      </form>
      {loading && <p role="status">Loading sales summary…</p>}
      {requestError && <p className="order-error" role="alert">{requestError}</p>}
      {result && !report && <p role="status">Orders changed. View summary to refresh the report.</p>}
      {report && (
        <div>
          <p role="status">{report.from} through {report.through} · {report.timeZone}</p>
          <dl className="sales-totals">
            <div><dt>Completed order count</dt><dd>{report.completedOrderCount}</dd></div>
            <div><dt>Total sales</dt><dd>{formatSalesAmount(report.salesTotalSatang)}</dd></div>
          </dl>
          {report.completedOrderCount === 0 && <p>No completed and simulated-paid orders in this period.</p>}
          {report.products.length > 0 && (
            <div className="sales-products">
              <table aria-label="Sales by product">
                <thead><tr><th scope="col">Product</th><th scope="col">Units sold</th><th scope="col">Sales amount</th></tr></thead>
                <tbody>
                  {report.products.map((product) => (
                    <tr key={product.menuItemId}>
                      <th scope="row">{product.menuItemName}</th>
                      <td>{product.quantity}</td>
                      <td>{formatSalesAmount(product.salesTotalSatang)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
