import { useEffect, useState, useCallback } from 'react';
import { db } from '../lib/db';
import InvoiceView from '../components/InvoiceView';

const money = (n) =>
  '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in your local time

export default function Bills() {
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState(today());
  const [billNo, setBillNo] = useState('');
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const data = await db.getSales({
        billNo: billNo.trim(),
        from: from ? new Date(from + 'T00:00:00').toISOString() : undefined,
        to: to ? new Date(to + 'T23:59:59.999').toISOString() : undefined,
      });
      setSales(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [from, to, billNo]);

  useEffect(() => {
    load();
  }, [load]);

  const open = async (id) => {
    try {
      setError('');
      setSelected(await db.getSale(id));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      setError(e.message);
    }
  };

  const totalAmount = sales.reduce((s, x) => s + Number(x.total), 0);

  return (
    <div className="page">
      <h2>Bills</h2>

      {selected && (
        <InvoiceView sale={selected} title={`Bill #${selected.bill_no}`} onClose={() => setSelected(null)} />
      )}

      <div className="toolbar">
        <label className="field">From
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="field">To
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <label className="field">Bill no.
          <input type="number" min="1" value={billNo} onChange={(e) => setBillNo(e.target.value)} placeholder="e.g. 12" />
        </label>
      </div>

      <div className="cards">
        <div className="stat"><span>Bills</span><b>{sales.length}</b></div>
        <div className="stat"><span>Total sales</span><b>{money(totalAmount)}</b></div>
      </div>

      {error && <p className="error">{error}</p>}

      {loading ? (
        <p>Loading...</p>
      ) : sales.length === 0 ? (
        <p>No bills found.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
                <tr><th>Bill</th><th>Date & time</th><th>Customer</th><th>Payment</th><th>Total</th><th>Due</th><th></th></tr>
            </thead>
            <tbody>
              {sales.map((s) => (
                <tr key={s.id}>
                    <td>#{s.bill_no}</td>
                    <td>{new Date(s.sale_date).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
                    <td>{s.customers?.name || 'Walk-in'}</td>
                    <td>{Number(s.paid) === 0 && Number(s.total) > 0 ? 'CREDIT' : s.payment_mode.toUpperCase()}</td>
                    <td>{money(s.total)}</td>
                    <td className={Number(s.total) > Number(s.paid) ? 'warn' : ''}>
                     {Number(s.total) > Number(s.paid) ? money(Number(s.total) - Number(s.paid)) : '-'}
                    </td>
                    <td><button onClick={() => open(s.id)}>View / Print</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {sales.length === 500 && <p className="muted">Showing the latest 500 bills. Narrow the dates to see others.</p>}
    </div>
  );
}