import { useEffect, useState, useCallback } from 'react';
import { db } from '../lib/db';

const money = (n) =>
  '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const dateStr = (d) =>
  new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export default function SaleActions({ sale, onChanged }) {
  const [panel, setPanel] = useState(null); // 'return' | 'cancel' | null
  const [returns, setReturns] = useState([]);
  const [qtys, setQtys] = useState({});
  const [restock, setRestock] = useState(true);
  const [mode, setMode] = useState('cash');
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const loadReturns = useCallback(async () => {
    try {
      setReturns(await db.getSaleReturns(sale.id));
    } catch (e) {
      setError(e.message);
    }
  }, [sale.id]);

  useEffect(() => {
    setPanel(null);
    setQtys({});
    setNote('');
    setReason('');
    setError('');
    setMsg('');
    loadReturns();
  }, [sale.id, loadReturns]);

  const cancelled = sale.status === 'cancelled';

  // quantity already returned per sale item
  const returned = {};
  returns.forEach((r) =>
    r.sale_return_items.forEach((i) => {
      returned[i.sale_item_id] = (returned[i.sale_item_id] || 0) + i.qty;
    })
  );

  const factor = Number(sale.subtotal) > 0 ? Number(sale.total) / Number(sale.subtotal) : 1;
  const unit = (it) => round2(Number(it.price) * factor);
  const lines = sale.sale_items
    .map((it) => ({ it, qty: parseInt(qtys[it.id], 10) || 0 }))
    .filter((x) => x.qty > 0);
  const refundPreview = round2(lines.reduce((s, x) => s + unit(x.it) * x.qty, 0));
  const allReturned = sale.sale_items.every((it) => (returned[it.id] || 0) >= it.qty);

  const setQty = (it, value) => {
    const remaining = it.qty - (returned[it.id] || 0);
    let n = parseInt(value, 10);
    if (!n || n < 0) n = 0;
    if (n > remaining) n = remaining;
    setQtys({ ...qtys, [it.id]: n === 0 ? '' : String(n) });
  };

  const processReturn = async () => {
    setError('');
    setMsg('');
    if (!lines.length) {
      setError('Enter the quantity to return for at least one item.');
      return;
    }
    if (!window.confirm(`Process return of ${money(refundPreview)}?`)) return;
    try {
      setBusy(true);
      const r = await db.createReturn({
        saleId: sale.id,
        items: lines.map((x) => ({ sale_item_id: x.it.id, qty: x.qty })),
        mode,
        restock,
        note,
      });
      const parts = [];
      if (Number(r.credit_adjust) > 0) parts.push(`${money(r.credit_adjust)} reduced from the customer's balance`);
      if (Number(r.cash_refund) > 0) parts.push(`${money(r.cash_refund)} to give back (${mode.toUpperCase()})`);
      setMsg(`Return saved. Refund ${money(r.refund)}: ${parts.join(' and ') || 'nothing to pay'}.${restock ? ' Stock added back.' : ' Stock not changed.'}`);
      setQtys({});
      setNote('');
      setPanel(null);
      await loadReturns();
      onChanged && (await onChanged());
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const doCancel = async () => {
    setError('');
    setMsg('');
    if (!reason.trim()) {
      setError('Enter a reason for cancelling.');
      return;
    }
    if (!window.confirm(`Cancel bill #${sale.bill_no}? Stock will be added back. This cannot be undone.`)) return;
    try {
      setBusy(true);
      const r = await db.cancelSale({ saleId: sale.id, reason });
      const parts = [];
      if (Number(r.credit_adjust) > 0) parts.push(`${money(r.credit_adjust)} removed from the customer's balance`);
      if (Number(r.cash_refund) > 0) parts.push(`${money(r.cash_refund)} to give back to the customer`);
      setMsg(`Bill cancelled and stock added back. ${parts.join('; ')}.`);
      setPanel(null);
      setReason('');
      onChanged && (await onChanged());
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card">
      <h3>Bill #{sale.bill_no}</h3>
      {error && <p className="error">{error}</p>}
      {msg && <p className="ok">{msg}</p>}

      {cancelled ? (
        <p className="error">
          CANCELLED {sale.cancelled_at ? `on ${dateStr(sale.cancelled_at)}` : ''}. Reason: {sale.cancel_reason}.
          Amount to give back: {money(sale.cancel_refund)}.
        </p>
      ) : (
        <div className="row">
          <button onClick={() => { setPanel(panel === 'return' ? null : 'return'); setError(''); }} disabled={allReturned}>
            {allReturned ? 'Fully returned' : 'Return items'}
          </button>
          <button
            className="danger"
            onClick={() => { setPanel(panel === 'cancel' ? null : 'cancel'); setError(''); }}
            disabled={returns.length > 0}
            title={returns.length > 0 ? 'This bill has returns' : ''}
          >
            Cancel bill
          </button>
        </div>
      )}
      {!cancelled && returns.length > 0 && (
        <p className="muted">A bill that already has returns cannot be cancelled.</p>
      )}

      {panel === 'return' && !cancelled && (
        <div className="card">
          <h4>Return items</h4>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Item</th><th>Sold</th><th>Returned</th><th>Refund each</th><th>Return qty</th></tr>
              </thead>
              <tbody>
                {sale.sale_items.map((it) => {
                  const done = returned[it.id] || 0;
                  const remaining = it.qty - done;
                  return (
                    <tr key={it.id}>
                      <td>{it.name}</td>
                      <td>{it.qty}</td>
                      <td>{done}</td>
                      <td>{money(unit(it))}</td>
                      <td>
                        <input
                          className="qty"
                          type="number"
                          min="0"
                          max={remaining}
                          disabled={remaining === 0}
                          value={qtys[it.id] || ''}
                          onChange={(e) => setQty(it, e.target.value)}
                          placeholder="0"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="muted">Refund each includes the bill's discount share.</p>

          <label className="check">
            <input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} />
            Add the returned parts back to stock (untick if damaged or not resellable)
          </label>

          <div className="grid">
            <label>Give back by
              <select value={mode} onChange={(e) => setMode(e.target.value)}>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="card">Card</option>
              </select>
            </label>
            <label>Note (optional)
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="reason for return" />
            </label>
          </div>

          <div className="totals">
            <div className="grand"><span>Refund value</span><b>{money(refundPreview)}</b></div>
            {sale.customer_id && (
              <div className="muted">
                <span>Credit customers: the unpaid amount on this bill is reduced first, the rest is given back.</span>
              </div>
            )}
          </div>
          <button className="big" onClick={processReturn} disabled={busy || !lines.length}>
            {busy ? 'Saving...' : `Process return · ${money(refundPreview)}`}
          </button>
        </div>
      )}

      {panel === 'cancel' && !cancelled && (
        <div className="card">
          <h4>Cancel this bill</h4>
          <p className="muted">
            All items go back to stock. If the customer paid, that amount is given back. If it was a credit bill, the unpaid amount is removed from their balance.
          </p>
          <label className="field">Reason (required)
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. wrong part billed" />
          </label>
          <div className="row">
            <button className="danger" onClick={doCancel} disabled={busy}>
              {busy ? 'Cancelling...' : 'Confirm cancel'}
            </button>
            <button className="secondary" onClick={() => setPanel(null)}>Back</button>
          </div>
        </div>
      )}

      {returns.length > 0 && (
        <>
          <h4>Returns on this bill</h4>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Items</th><th>Refund</th><th>From balance</th><th>Given back</th></tr></thead>
              <tbody>
                {returns.map((r) => (
                  <tr key={r.id}>
                    <td>{dateStr(r.return_date)}</td>
                    <td>{r.sale_return_items.map((i) => `${i.name} x${i.qty}`).join(', ')}</td>
                    <td>{money(r.refund_amount)}</td>
                    <td>{money(r.credit_adjust)}</td>
                    <td>{money(r.cash_refund)} {Number(r.cash_refund) > 0 ? `(${r.refund_mode})` : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}