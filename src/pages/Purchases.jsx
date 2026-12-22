import { useEffect, useState, useCallback } from 'react';
import { db } from '../lib/db';

const money = (n) =>
  '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const dateStr = (d) =>
  new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const ymd = (d) => d.toLocaleDateString('en-CA');

/* ---------------- New purchase ---------------- */
function NewPurchase({ onSaved }) {
  const [supplier, setSupplier] = useState('');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [suppliers, setSuppliers] = useState([]);
  const [search, setSearch] = useState('');
  const [results, setResults] = useState([]);
  const [lines, setLines] = useState([]); // { product, qty, buy, sell } (inputs kept as text)
  const [updateBuy, setUpdateBuy] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    db.getSuppliers().then(setSuppliers).catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    const term = search.trim();
    if (!term) {
      setResults([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const data = await db.getProducts(term);
        if (!cancelled) setResults(data.slice(0, 20));
      } catch (e) {
        if (!cancelled) setError(e.message);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [search]);

  const addLine = (p) => {
    setError('');
    setMsg('');
    const found = lines.find((l) => l.product.id === p.id);
    if (found) {
      setLines(lines.map((l) => (l.product.id === p.id ? { ...l, qty: String((parseInt(l.qty, 10) || 0) + 1) } : l)));
    } else {
      setLines([...lines, { product: p, qty: '1', buy: String(p.buy_price), sell: String(p.sell_price) }]);
    }
    setSearch('');
    setResults([]);
  };

  const onSearchKey = async (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const term = search.trim();
    if (!term) return;
    try {
      const data = await db.getProducts(term);
      const exact = data.find((p) => p.part_no.toLowerCase() === term.toLowerCase());
      const pick = exact || (data.length === 1 ? data[0] : null);
      if (pick) addLine(pick);
      else setResults(data.slice(0, 20));
    } catch (err) {
      setError(err.message);
    }
  };

  const update = (id, field, value) =>
    setLines(lines.map((l) => (l.product.id === id ? { ...l, [field]: value } : l)));
  const remove = (id) => setLines(lines.filter((l) => l.product.id !== id));

  const total = round2(
    lines.reduce((s, l) => s + (parseInt(l.qty, 10) || 0) * (Number(l.buy) || 0), 0)
  );

  const save = async () => {
    setError('');
    setMsg('');
    if (!supplier.trim()) {
      setError('Enter the supplier name.');
      return;
    }
    if (!lines.length) {
      setError('Add at least one item.');
      return;
    }

    const items = [];
    for (const l of lines) {
      const qty = Number(l.qty);
      const buy = Number(l.buy);
      if (!Number.isInteger(qty) || qty < 1) {
        setError(`Quantity for ${l.product.name} must be a whole number, 1 or more.`);
        return;
      }
      if (l.buy === '' || !(buy >= 0)) {
        setError(`Enter a valid buy price for ${l.product.name}.`);
        return;
      }
      let sell = null;
      if (l.sell !== '') {
        if (!(Number(l.sell) >= 0)) {
          setError(`Enter a valid sell price for ${l.product.name}.`);
          return;
        }
        if (Number(l.sell) !== Number(l.product.sell_price)) sell = Number(l.sell);
      }
      items.push({ product_id: l.product.id, qty, buy_price: buy, sell_price: sell });
    }

    try {
      setSaving(true);
      await db.createPurchase({ supplier: supplier.trim(), invoiceNo, items, updateBuy });
      setMsg(`Purchase saved: ${money(total)} from ${supplier.trim()}. Stock updated.`);
      setLines([]);
      setSupplier('');
      setInvoiceNo('');
      db.getSuppliers().then(setSuppliers).catch(() => {});
      onSaved && onSaved();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      {error && <p className="error">{error}</p>}
      {msg && <p className="ok">{msg}</p>}

      <div className="card">
        <div className="grid">
          <label>Supplier
            <input list="supplier-list" value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="Supplier name" />
            <datalist id="supplier-list">
              {suppliers.map((s) => <option key={s} value={s} />)}
            </datalist>
          </label>
          <label>Supplier invoice no. (optional)
            <input value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} />
          </label>
        </div>
      </div>

      <input
        className="search"
        placeholder="Search part to add (Enter adds exact part no)..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        onKeyDown={onSearchKey}
      />
      <div className="results">
        {results.map((p) => (
          <button key={p.id} className="result" onClick={() => addLine(p)}>
            <span>
              <b>{p.name}</b><br />
              <small>{p.part_no} · {p.brand} · {p.vehicle_model}</small>
            </span>
            <span className="right">
              <small>Stock: {p.stock}</small><br />
              <small>Buy {money(p.buy_price)}</small>
            </span>
          </button>
        ))}
        {search.trim() && results.length === 0 && (
          <p className="muted">No match. New part? Add it on the Products page first.</p>
        )}
      </div>

      <div className="card">
        <h3>Items received</h3>
        {lines.length === 0 ? (
          <p className="muted">Search and tap a part to add it.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Item</th><th>Qty</th><th>Buy price</th><th>Sell price</th><th>Amount</th><th></th></tr>
              </thead>
              <tbody>
                {lines.map((l) => {
                  const buyN = Number(l.buy) || 0;
                  const sellN = l.sell === '' ? Number(l.product.sell_price) : Number(l.sell);
                  return (
                    <tr key={l.product.id}>
                      <td>
                        {l.product.name}<br />
                        <small className="muted">Stock now: {l.product.stock}</small>
                        {buyN > sellN && <><br /><small className="warn">Buy price is above sell price</small></>}
                      </td>
                      <td><input className="qty" type="number" min="1" value={l.qty} onChange={(e) => update(l.product.id, 'qty', e.target.value)} /></td>
                      <td><input className="qty" type="number" min="0" step="any" value={l.buy} onChange={(e) => update(l.product.id, 'buy', e.target.value)} /></td>
                      <td><input className="qty" type="number" min="0" step="any" value={l.sell} onChange={(e) => update(l.product.id, 'sell', e.target.value)} /></td>
                      <td>{money((parseInt(l.qty, 10) || 0) * buyN)}</td>
                      <td><button className="danger" onClick={() => remove(l.product.id)}>✕</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <label className="check">
          <input type="checkbox" checked={updateBuy} onChange={(e) => setUpdateBuy(e.target.checked)} />
          Update product buy price to these prices
        </label>

        <div className="totals">
          <div className="grand"><span>Purchase total</span><b>{money(total)}</b></div>
        </div>
        <button className="big" onClick={save} disabled={saving || !lines.length}>
          {saving ? 'Saving...' : `Save purchase · ${money(total)}`}
        </button>
      </div>
    </div>
  );
}

/* ---------------- History ---------------- */
function History({ refreshKey }) {
  const [from, setFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return ymd(d);
  });
  const [to, setTo] = useState(() => ymd(new Date()));
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      setRows(
        await db.getPurchases({
          from: from ? new Date(from + 'T00:00:00').toISOString() : undefined,
          to: to ? new Date(to + 'T23:59:59.999').toISOString() : undefined,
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
  }, [load, refreshKey]);

  const open = async (id) => {
    try {
      setError('');
      setSelected(await db.getPurchase(id));
    } catch (e) {
      setError(e.message);
    }
  };

  const total = rows.reduce((s, r) => s + Number(r.total), 0);

  return (
    <div>
      {error && <p className="error">{error}</p>}

      {selected && (
        <div className="card">
          <div className="row spread">
            <div>
              <h3>{selected.supplier}</h3>
              <p className="muted">
                {dateStr(selected.purchase_date)}
                {selected.invoice_no ? ` · Invoice ${selected.invoice_no}` : ''}
              </p>
            </div>
            <button className="secondary" onClick={() => setSelected(null)}>Close</button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Part No</th><th>Item</th><th>Qty</th><th>Buy price</th><th>Amount</th></tr></thead>
              <tbody>
                {selected.purchase_items.map((it) => (
                  <tr key={it.id}>
                    <td>{it.products?.part_no}</td>
                    <td>{it.products?.name}</td>
                    <td>{it.qty}</td>
                    <td>{money(it.buy_price)}</td>
                    <td>{money(it.qty * it.buy_price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p><b>Total: {money(selected.total)}</b></p>
        </div>
      )}

      <div className="toolbar">
        <label className="field">From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="field">To<input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
      </div>

      <div className="cards">
        <div className="stat"><span>Purchases</span><b>{rows.length}</b></div>
        <div className="stat"><span>Total purchased</span><b>{money(total)}</b></div>
      </div>

      {loading ? (
        <p>Loading...</p>
      ) : rows.length === 0 ? (
        <p>No purchases found.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Supplier</th><th>Invoice</th><th>Total</th><th></th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{dateStr(r.purchase_date)}</td>
                  <td>{r.supplier}</td>
                  <td>{r.invoice_no || '-'}</td>
                  <td>{money(r.total)}</td>
                  <td><button onClick={() => open(r.id)}>View</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ---------------- Page ---------------- */
export default function Purchases() {
  const [tab, setTab] = useState('new');
  const [refreshKey, setRefreshKey] = useState(0);

  return (
    <div className="page">
      <h2>Purchases (stock in)</h2>
      <div className="row">
        <button className={tab === 'new' ? '' : 'secondary'} onClick={() => setTab('new')}>New purchase</button>
        <button className={tab === 'history' ? '' : 'secondary'} onClick={() => setTab('history')}>History</button>
      </div>
      <div style={{ marginTop: 12 }}>
        {tab === 'new' ? (
          <NewPurchase onSaved={() => setRefreshKey((k) => k + 1)} />
        ) : (
          <History refreshKey={refreshKey} />
        )}
      </div>
    </div>
  );
}