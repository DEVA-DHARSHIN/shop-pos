import { useEffect, useState } from 'react';
import { db } from '../lib/db';

const money = (n) =>
  '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function CustomerPicker({ value, onChange }) {
  const [search, setSearch] = useState('');
  const [results, setResults] = useState([]);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const term = search.trim();
    if (!term) {
      setResults([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const data = await db.getCustomers(term);
        if (!cancelled) setResults(data.slice(0, 8));
      } catch (e) {
        if (!cancelled) setError(e.message);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [search]);

  const pick = (c) => {
    onChange(c);
    setSearch('');
    setResults([]);
    setAdding(false);
    setError('');
  };

  const create = async () => {
    if (!name.trim()) {
      setError('Customer name is required.');
      return;
    }
    try {
      setBusy(true);
      setError('');
      const c = await db.addCustomer({ name: name.trim(), phone: phone.trim() });
      setName('');
      setPhone('');
      pick(c);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (value) {
    return (
      <div className="chip">
        <span>
          <b>{value.name}</b>
          {value.phone ? ` · ${value.phone}` : ''}
          <br />
          <small className={Number(value.balance) > 0 ? 'warn' : 'muted'}>
            Previous balance: {money(value.balance)}
          </small>
        </span>
        <button className="secondary" onClick={() => onChange(null)}>Change</button>
      </div>
    );
  }

  return (
    <div>
      <div className="row">
        <input
          placeholder="Customer (optional) - search name or phone"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button className="secondary" onClick={() => setAdding(!adding)}>
          {adding ? 'Cancel' : '+ New'}
        </button>
      </div>

      {results.length > 0 && (
        <div className="results">
          {results.map((c) => (
            <button key={c.id} className="result" onClick={() => pick(c)}>
              <span><b>{c.name}</b> <small>{c.phone}</small></span>
              <span className="right">
                <small className={Number(c.balance) > 0 ? 'warn' : ''}>{money(c.balance)}</small>
              </span>
            </button>
          ))}
        </div>
      )}

      {adding && (
        <div className="card">
          <div className="grid">
            <label>Name<input value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label>Phone<input value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
          </div>
          <div className="row">
            <button onClick={create} disabled={busy}>{busy ? 'Saving...' : 'Save customer'}</button>
          </div>
        </div>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}