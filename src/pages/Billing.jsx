import { useEffect, useState } from 'react';
import { db } from '../lib/db';
import InvoiceView from '../components/InvoiceView';
import CustomerPicker from '../components/CustomerPicker';

const money = (n) =>
  '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

export default function Billing() {
  const [search, setSearch] = useState('');
  const [results, setResults] = useState([]);
  const [cart, setCart] = useState([]); // [{ product, qty }]
  const [discount, setDiscount] = useState('');
  const [mode, setMode] = useState('cash');
  const [customer, setCustomer] = useState(null);
  const [paidInput, setPaidInput] = useState(''); // empty = paid in full
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(null);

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

  const addToCart = (p) => {
    setError('');
    setDone(null);
    const found = cart.find((x) => x.product.id === p.id);
    const current = found ? found.qty : 0;
    if (p.stock <= 0) {
      setError(`${p.name} is out of stock.`);
      return;
    }
    if (current >= p.stock) {
      setError(`Only ${p.stock} in stock for ${p.name}.`);
      return;
    }
    setCart(
      found
        ? cart.map((x) => (x.product.id === p.id ? { ...x, qty: x.qty + 1 } : x))
        : [...cart, { product: p, qty: 1 }]
    );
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
      if (pick) {
        addToCart(pick);
        setSearch('');
        setResults([]);
      } else {
        setResults(data.slice(0, 20));
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const setQty = (id, value) => {
    setError('');
    setCart(
      cart.map((x) => {
        if (x.product.id !== id) return x;
        let n = parseInt(value, 10);
        if (!n || n < 1) n = 1;
        if (n > x.product.stock) {
          setError(`Only ${x.product.stock} in stock for ${x.product.name}.`);
          n = x.product.stock;
        }
        return { ...x, qty: n };
      })
    );
  };

  const removeItem = (id) => setCart(cart.filter((x) => x.product.id !== id));

  // totals (selling price is GST-inclusive)
  const subtotal = round2(cart.reduce((s, x) => s + Number(x.product.sell_price) * x.qty, 0));
  const gst = round2(
    cart.reduce(
      (s, x) =>
        s +
        (Number(x.product.sell_price) * x.qty * Number(x.product.gst_percent)) /
          (100 + Number(x.product.gst_percent)),
      0
    )
  );
  const disc = round2(Math.min(Math.max(Number(discount) || 0, 0), subtotal));
  const total = round2(subtotal - disc);
  const paidNow = paidInput === '' ? total : round2(Math.min(Math.max(Number(paidInput) || 0, 0), total));
  const due = round2(total - paidNow);

  const save = async () => {
    if (!cart.length || saving) return;
    setError('');
    if (due > 0 && !customer) {
      setError('Select or add a customer for a credit (udhar) bill.');
      return;
    }
    setSaving(true);
    try {
      const id = await db.createSale({
        customerId: customer ? customer.id : null,
        discount: disc,
        paid: paidNow,
        mode,
        items: cart.map((x) => ({ product_id: x.product.id, qty: x.qty })),
      });
      const sale = await db.getSale(id);
      setDone(sale);
      setCart([]);
      setDiscount('');
      setPaidInput('');
      setCustomer(null);
      setSearch('');
      setResults([]);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page">
      <h2>Billing</h2>
      {error && <p className="error">{error}</p>}

      {done && (
        <InvoiceView
          sale={done}
          title={`Bill #${done.bill_no} saved`}
          onClose={() => setDone(null)}
          closeLabel="New bill"
        />
      )}

      <div className="bill-layout">
        <div className="bill-left">
          <input
            autoFocus
            className="search"
            placeholder="Search part no, name, brand, vehicle... (Enter to add)"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={onSearchKey}
          />
          <div className="results">
            {results.map((p) => (
              <button
                key={p.id}
                className="result"
                disabled={p.stock <= 0}
                onClick={() => addToCart(p)}
              >
                <span>
                  <b>{p.name}</b>
                  <br />
                  <small>{p.part_no} · {p.brand} · {p.vehicle_model}</small>
                </span>
                <span className="right">
                  {money(p.sell_price)}
                  <br />
                  <small className={p.stock <= p.low_stock_limit ? 'warn' : ''}>
                    {p.stock <= 0 ? 'Out of stock' : `Stock: ${p.stock}`}
                  </small>
                </span>
              </button>
            ))}
            {search.trim() && results.length === 0 && <p className="muted">No match.</p>}
          </div>
        </div>

        <div className="bill-right card">
          <h3>Cart</h3>
          {cart.length === 0 ? (
            <p className="muted">Search and tap a part to add it.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Item</th><th>Price</th><th>Qty</th><th>Amount</th><th></th></tr>
                </thead>
                <tbody>
                  {cart.map((x) => (
                    <tr key={x.product.id}>
                      <td>{x.product.name}</td>
                      <td>{money(x.product.sell_price)}</td>
                      <td>
                        <input
                          className="qty"
                          type="number"
                          min="1"
                          max={x.product.stock}
                          value={x.qty}
                          onChange={(e) => setQty(x.product.id, e.target.value)}
                        />
                      </td>
                      <td>{money(x.product.sell_price * x.qty)}</td>
                      <td><button className="danger" onClick={() => removeItem(x.product.id)}>✕</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="totals">
            <CustomerPicker value={customer} onChange={setCustomer} />

            <div><span>Subtotal</span><b>{money(subtotal)}</b></div>
            <div>
              <span>Discount (₹)</span>
              <input
                className="qty wide"
                type="number"
                min="0"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                placeholder="0"
              />
            </div>
            <div className="grand"><span>Total</span><b>{money(total)}</b></div>
            <div className="muted"><span>GST included in total</span><span>{money(gst)}</span></div>

            <div>
              <span>Paid now (₹)</span>
              <input
                className="qty wide"
                type="number"
                min="0"
                value={paidInput}
                onChange={(e) => setPaidInput(e.target.value)}
                placeholder={String(total)}
              />
            </div>
            <div className="row">
              <button className="secondary" onClick={() => setPaidInput('')}>Full paid</button>
              <button className="secondary" onClick={() => setPaidInput('0')}>All credit</button>
            </div>
            {due > 0 && (
              <div className="warn">
                <span>Balance due (udhar)</span>
                <b>{money(due)}</b>
              </div>
            )}
            {due > 0 && customer && (
              <div className="muted">
                <span>New balance of {customer.name}</span>
                <span>{money(Number(customer.balance) + due)}</span>
              </div>
            )}

            <div>
              <span>Payment mode</span>
              <select value={mode} onChange={(e) => setMode(e.target.value)}>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="card">Card</option>
              </select>
            </div>
          </div>

          <button className="big" onClick={save} disabled={!cart.length || saving}>
            {saving ? 'Saving...' : `Save bill · ${money(total)}`}
          </button>
        </div>
      </div>
    </div>
  );
}