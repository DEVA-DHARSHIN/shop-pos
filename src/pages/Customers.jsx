import { useEffect, useState, useCallback } from 'react';
import { db } from '../lib/db';

const money = (n) =>
  '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmt = (d) =>
  new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

export default function Customers() {
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [dueOnly, setDueOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [form, setForm] = useState(null); // { id?, name, phone }
  const [selected, setSelected] = useState(null);
  const [sales, setSales] = useState([]);
  const [payments, setPayments] = useState([]);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (term) => {
    try {
      setLoading(true);
      setCustomers(await db.getCustomers(term));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => load(search), 300);
    return () => clearTimeout(t);
  }, [search, load]);

  const openCustomer = async (id) => {
    try {
      setError('');
      setAmount('');
      setNote('');
      const [c, s, p] = await Promise.all([
        db.getCustomer(id),
        db.getCustomerSales(id),
        db.getCustomerPayments(id),
      ]);
      setSelected(c);
      setSales(s);
      setPayments(p);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      setError(e.message);
    }
  };

  const saveForm = async (e) => {
    e.preventDefault();
    setError('');
    setMsg('');
    if (!form.name.trim()) {
      setError('Customer name is required.');
      return;
    }
    try {
      setBusy(true);
      const payload = { name: form.name.trim(), phone: form.phone.trim() };
      if (form.id) await db.updateCustomer(form.id, payload);
      else await db.addCustomer(payload);
      setForm(null);
      await load(search);
      if (form.id && selected && selected.id === form.id) await openCustomer(form.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const removeCustomer = async (c) => {
    if (!window.confirm(`Delete customer "${c.name}"?`)) return;
    try {
      await db.deleteCustomer(c.id);
      setSelected(null);
      await load(search);
    } catch (err) {
      setError(
        err.message.toLowerCase().includes('foreign key')
          ? 'This customer has bills or payments, so it cannot be deleted.'
          : err.message
      );
    }
  };

  const takePayment = async () => {
    setError('');
    setMsg('');
    const amt = Math.round(Number(amount) * 100) / 100;
    if (!(amt > 0)) {
      setError('Enter an amount more than 0.');
      return;
    }
    if (amt > Number(selected.balance)) {
      setError(`Amount is more than the balance due (${money(selected.balance)}).`);
      return;
    }
    try {
      setBusy(true);
      await db.recordPayment({ customerId: selected.id, amount: amt, note });
      setMsg(`Payment of ${money(amt)} recorded.`);
      await load(search);
      await openCustomer(selected.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const totalDue = customers.reduce((s, c) => s + Number(c.balance), 0);
  const withDue = customers.filter((c) => Number(c.balance) > 0);
  const shown = dueOnly ? withDue : customers;

  return (
    <div className="page">
      <h2>Customers</h2>

      <div className="cards">
        <div className="stat"><span>Customers</span><b>{customers.length}</b></div>
        <div className="stat"><span>Customers with balance</span><b>{withDue.length}</b></div>
        <div className="stat"><span>Total to collect</span><b className={totalDue > 0 ? 'warn' : ''}>{money(totalDue)}</b></div>
      </div>

      {error && <p className="error">{error}</p>}
      {msg && <p className="ok">{msg}</p>}

      {selected && (
        <div className="card">
          <div className="row spread">
            <div>
              <h3>{selected.name}</h3>
              <p className="muted">{selected.phone || 'No phone'}</p>
            </div>
            <div className="right">
              <span className="muted">Balance due</span>
              <div className={`bigtext ${Number(selected.balance) > 0 ? 'warn' : ''}`}>{money(selected.balance)}</div>
            </div>
          </div>

          {Number(selected.balance) > 0 && (
            <div className="grid">
              <label>Payment received (₹)
                <input type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </label>
              <label>Note (optional)
                <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="cash / UPI..." />
              </label>
            </div>
          )}
          <div className="row">
            {Number(selected.balance) > 0 && (
              <>
                <button onClick={takePayment} disabled={busy}>{busy ? 'Saving...' : 'Record payment'}</button>
                <button className="secondary" onClick={() => setAmount(String(selected.balance))}>Full amount</button>
              </>
            )}
            <button className="secondary" onClick={() => setForm({ id: selected.id, name: selected.name, phone: selected.phone || '' })}>Edit</button>
            <button className="danger" onClick={() => removeCustomer(selected)}>Delete</button>
            <button className="secondary" onClick={() => setSelected(null)}>Close</button>
          </div>

          <h4>Bills</h4>
          {sales.length === 0 ? (
            <p className="muted">No bills yet.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Bill</th><th>Date</th><th>Total</th><th>Paid</th><th>Due</th></tr></thead>
                <tbody>
                  {sales.map((s) => (
                    <tr key={s.id}>
                      <td>#{s.bill_no}</td>
                      <td>{fmt(s.sale_date)}</td>
                      <td>{money(s.total)}</td>
                      <td>{money(s.paid)}</td>
                      <td className={Number(s.total) > Number(s.paid) ? 'warn' : ''}>{money(Number(s.total) - Number(s.paid))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h4>Payments received</h4>
          {payments.length === 0 ? (
            <p className="muted">No payments yet.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Date</th><th>Amount</th><th>Note</th></tr></thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id}><td>{fmt(p.paid_at)}</td><td>{money(p.amount)}</td><td>{p.note}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <div className="toolbar">
        <input
          className="search"
          placeholder="Search name or phone..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <label className="check">
          <input type="checkbox" checked={dueOnly} onChange={(e) => setDueOnly(e.target.checked)} />
          Balance due only
        </label>
        <button onClick={() => setForm({ name: '', phone: '' })}>+ Add customer</button>
      </div>

      {form && (
        <form className="card" onSubmit={saveForm}>
          <h3>{form.id ? 'Edit customer' : 'Add customer'}</h3>
          <div className="grid">
            <label>Name
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </label>
            <label>Phone
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </label>
          </div>
          <div className="row">
            <button type="submit" disabled={busy}>{busy ? 'Saving...' : 'Save'}</button>
            <button type="button" className="secondary" onClick={() => setForm(null)}>Cancel</button>
          </div>
        </form>
      )}

      {loading ? (
        <p>Loading...</p>
      ) : shown.length === 0 ? (
        <p>No customers found.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Phone</th><th>Balance due</th><th></th></tr></thead>
            <tbody>
              {shown.map((c) => (
                <tr key={c.id}>
                  <td>{c.name}</td>
                  <td>{c.phone}</td>
                  <td className={Number(c.balance) > 0 ? 'warn' : ''}>{money(c.balance)}</td>
                  <td><button onClick={() => openCustomer(c.id)}>Open</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}