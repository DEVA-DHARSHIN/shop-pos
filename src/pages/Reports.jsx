import { useEffect, useMemo, useState, useCallback } from 'react';
import { db } from '../lib/db';

const money = (n) =>
  '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ymd = (d) => d.toLocaleDateString('en-CA');
const prettyDay = (k) =>
  new Date(k + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });

function presetRange(p) {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  if (p === 'today') return [ymd(now), ymd(now)];
  if (p === 'yesterday') {
    const d = new Date(now);
    d.setDate(d.getDate() - 1);
    return [ymd(d), ymd(d)];
  }
  if (p === 'last7') {
    const d = new Date(now);
    d.setDate(d.getDate() - 6);
    return [ymd(d), ymd(now)];
  }
  if (p === 'month') return [ymd(new Date(y, m, 1)), ymd(now)];
  if (p === 'lastmonth') return [ymd(new Date(y, m - 1, 1)), ymd(new Date(y, m, 0))];
  return null;
}

const PRESETS = [
  ['today', 'Today'],
  ['yesterday', 'Yesterday'],
  ['last7', 'Last 7 days'],
  ['month', 'This month'],
  ['lastmonth', 'Last month'],
  ['custom', 'Custom'],
];

function compute(data) {
  const days = {};
  const day = (k) => {
    if (!days[k]) days[k] = { date: k, bills: 0, sales: 0, refunds: 0, profit: 0 };
    return days[k];
  };
  const items = {};
  const collected = { cash: 0, upi: 0, card: 0 };
  const refundedBy = { cash: 0, upi: 0, card: 0 };
  let gst = 0;
  let discount = 0;
  let creditGiven = 0;

  data.sales.forEach((s) => {
    const d = day(ymd(new Date(s.sale_date)));
    const total = Number(s.total);
    const factor = Number(s.subtotal) > 0 ? total / Number(s.subtotal) : 1;
    let cost = 0;
    s.sale_items.forEach((it) => {
      cost += it.qty * Number(it.products?.buy_price || 0);
      const row = items[it.name] || (items[it.name] = { name: it.name, qty: 0, amount: 0 });
      row.qty += it.qty;
      row.amount += Number(it.price) * it.qty * factor;
    });
    d.bills += 1;
    d.sales += total;
    d.profit += total - cost;
    gst += Number(s.gst_amount);
    discount += Number(s.discount);
    creditGiven += total - Number(s.paid);
    if (collected[s.payment_mode] !== undefined) collected[s.payment_mode] += Number(s.paid);
  });

  data.returns.forEach((r) => {
    const d = day(ymd(new Date(r.return_date)));
    const refund = Number(r.refund_amount);
    const costBack = r.restocked
      ? r.sale_return_items.reduce((s, i) => s + i.qty * Number(i.products?.buy_price || 0), 0)
      : 0;
    d.refunds += refund;
    d.profit -= refund - costBack;
    if (refundedBy[r.refund_mode] !== undefined) refundedBy[r.refund_mode] += Number(r.cash_refund);
  });

  const dayRows = Object.values(days).sort((a, b) => (a.date < b.date ? 1 : -1));
  const sales = dayRows.reduce((s, d) => s + d.sales, 0);
  const refunds = dayRows.reduce((s, d) => s + d.refunds, 0);
  const profit = dayRows.reduce((s, d) => s + d.profit, 0);
  const bills = dayRows.reduce((s, d) => s + d.bills, 0);
  const net = sales - refunds;

  const topItems = Object.values(items).sort((a, b) => b.amount - a.amount).slice(0, 10);

  const purchases = data.purchases.reduce((s, p) => s + Number(p.total), 0);
  const paymentsIn = data.payments.reduce((s, p) => s + Number(p.amount), 0);

  const stockValue = data.products.reduce((s, p) => s + p.stock * Number(p.buy_price), 0);
  const stockSellValue = data.products.reduce((s, p) => s + p.stock * Number(p.sell_price), 0);
  const low = data.products.filter((p) => p.stock <= p.low_stock_limit).sort((a, b) => a.stock - b.stock);
  const dues = data.customers.reduce((s, c) => s + Number(c.balance), 0);

  return {
    dayRows, sales, refunds, net, profit, bills, margin: net > 0 ? (profit / net) * 100 : 0,
    topItems, purchases, paymentsIn, gst, discount, creditGiven, collected, refundedBy,
    stockValue, stockSellValue, low, dues,
  };
}

export default function Reports() {
  const initial = presetRange('today');
  const [preset, setPreset] = useState('today');
  const [from, setFrom] = useState(initial[0]);
  const [to, setTo] = useState(initial[1]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const choose = (p) => {
    setPreset(p);
    const r = presetRange(p);
    if (r) {
      setFrom(r[0]);
      setTo(r[1]);
    }
  };

  const load = useCallback(async () => {
    if (!from || !to) return;
    if (from > to) {
      setError('"From" date must not be after "To" date.');
      return;
    }
    try {
      setLoading(true);
      setError('');
      setData(
        await db.getReportData({
          from: new Date(from + 'T00:00:00').toISOString(),
          to: new Date(to + 'T23:59:59.999').toISOString(),
        })
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    load();
  }, [load]);

  const r = useMemo(() => (data ? compute(data) : null), [data]);

  return (
    <div className="page">
      <h2>Reports</h2>

      <div className="row wrap">
        {PRESETS.map(([key, label]) => (
          <button key={key} className={preset === key ? '' : 'secondary'} onClick={() => choose(key)}>
            {label}
          </button>
        ))}
      </div>

      <div className="toolbar">
        <label className="field">From
          <input type="date" value={from} onChange={(e) => { setPreset('custom'); setFrom(e.target.value); }} />
        </label>
        <label className="field">To
          <input type="date" value={to} onChange={(e) => { setPreset('custom'); setTo(e.target.value); }} />
        </label>
        <button className="secondary" onClick={load}>Refresh</button>
      </div>

      {error && <p className="error">{error}</p>}
      {loading && <p>Loading...</p>}

      {r && !loading && (
        <>
          <div className="cards">
            <div className="stat"><span>Bills</span><b>{r.bills}</b></div>
            <div className="stat"><span>Sales</span><b>{money(r.sales)}</b></div>
            <div className="stat"><span>Returns refunded</span><b>{money(r.refunds)}</b></div>
            <div className="stat"><span>Net sales</span><b>{money(r.net)}</b></div>
            <div className="stat"><span>Profit (approx.)</span><b className={r.profit < 0 ? 'warn' : ''}>{money(r.profit)}</b></div>
            <div className="stat"><span>Profit margin</span><b>{r.margin.toFixed(1)}%</b></div>
            <div className="stat"><span>Purchases (stock in)</span><b>{money(r.purchases)}</b></div>
            <div className="stat"><span>Credit given (unpaid)</span><b>{money(r.creditGiven)}</b></div>
            <div className="stat"><span>Udhar payments received</span><b>{money(r.paymentsIn)}</b></div>
          </div>
          <p className="muted">
            Profit uses each part's current buy price and excludes cancelled bills. Discount given: {money(r.discount)} · GST included in sales (before returns): {money(r.gst)}.
          </p>

          <h3>Money collected on bills</h3>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Mode</th><th>Collected</th><th>Refunds given</th><th>Net</th></tr></thead>
              <tbody>
                {['cash', 'upi', 'card'].map((m) => (
                  <tr key={m}>
                    <td>{m.toUpperCase()}</td>
                    <td>{money(r.collected[m])}</td>
                    <td>{money(r.refundedBy[m])}</td>
                    <td><b>{money(r.collected[m] - r.refundedBy[m])}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted">
            Udhar payments received ({money(r.paymentsIn)}) are not split by mode, because payments are recorded without a payment mode.
          </p>

          <h3>Day by day</h3>
          {r.dayRows.length === 0 ? (
            <p className="muted">No sales or returns in this period.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Date</th><th>Bills</th><th>Sales</th><th>Returns</th><th>Net</th><th>Profit</th></tr></thead>
                <tbody>
                  {r.dayRows.map((d) => (
                    <tr key={d.date}>
                      <td>{prettyDay(d.date)}</td>
                      <td>{d.bills}</td>
                      <td>{money(d.sales)}</td>
                      <td>{money(d.refunds)}</td>
                      <td>{money(d.sales - d.refunds)}</td>
                      <td className={d.profit < 0 ? 'warn' : ''}>{money(d.profit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h3>Top selling parts (by amount)</h3>
          {r.topItems.length === 0 ? (
            <p className="muted">No items sold in this period.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>#</th><th>Part</th><th>Qty sold</th><th>Amount</th></tr></thead>
                <tbody>
                  {r.topItems.map((it, i) => (
                    <tr key={it.name}><td>{i + 1}</td><td>{it.name}</td><td>{it.qty}</td><td>{money(it.amount)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h3>Stock and dues right now</h3>
          <p className="muted">These two sections show today's position, not the selected dates.</p>
          <div className="cards">
            <div className="stat"><span>Stock value (buy price)</span><b>{money(r.stockValue)}</b></div>
            <div className="stat"><span>Stock value (sell price)</span><b>{money(r.stockSellValue)}</b></div>
            <div className="stat"><span>Low-stock parts</span><b className={r.low.length ? 'warn' : ''}>{r.low.length}</b></div>
            <div className="stat"><span>Total to collect (udhar)</span><b className={r.dues > 0 ? 'warn' : ''}>{money(r.dues)}</b></div>
          </div>

          <h4>Low-stock list</h4>
          {r.low.length === 0 ? (
            <p className="muted">Nothing is low on stock.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Part No</th><th>Name</th><th>Stock</th><th>Limit</th></tr></thead>
                <tbody>
                  {r.low.map((p) => (
                    <tr key={p.id} className="low">
                      <td>{p.part_no}</td><td>{p.name}</td><td>{p.stock}</td><td>{p.low_stock_limit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h4>Customers who owe you</h4>
          {data.customers.length === 0 ? (
            <p className="muted">No pending balances.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Customer</th><th>Phone</th><th>Balance due</th></tr></thead>
                <tbody>
                  {data.customers.map((c) => (
                    <tr key={c.id}><td>{c.name}</td><td>{c.phone}</td><td className="warn">{money(c.balance)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}