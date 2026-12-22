import { useEffect, useState, useCallback } from 'react';
import { db } from '../lib/db';

const REASONS = ['Damaged', 'Lost / missing', 'Count correction', 'Found extra', 'Own use / sample', 'Other'];
const dateStr = (d) =>
  new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export default function Stock() {
  const [search, setSearch] = useState('');
  const [results, setResults] = useState([]);
  const [product, setProduct] = useState(null);
  const [counted, setCounted] = useState('');
  const [reason, setReason] = useState(REASONS[0]);
  const [note, setNote] = useState('');
  const [history, setHistory] = useState([]);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const loadHistory = useCallback(async () => {
    try {
      setHistory(await db.getAdjustments());
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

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
        if (!cancelled) setResults(data.slice(0, 15));
      } catch (e) {
        if (!cancelled) setError(e.message);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [search]);

  const pick = (p) => {
    setProduct(p);
    setCounted(String(p.stock));
    setSearch('');
    setResults([]);
    setError('');
    setMsg('');
  };

  const change = product && counted !== '' ? Number(counted) - product.stock : 0;

  const save = async () => {
    setError('');
    setMsg('');
    const n = Number(counted);
    if (counted === '' || !Number.isInteger(n) || n < 0) {
      setError('Enter the counted stock as a whole number (0 or more).');
      return;
    }
    if (reason === 'Other' && !note.trim()) {
      setError('Please write a note when the reason is "Other".');
      return;
    }
    try {
      setBusy(true);
      const fresh = await db.getProduct(product.id); // latest stock, in case a bill was made meanwhile
      const diff = n - fresh.stock;
      if (diff === 0) {
        setError(`Stock is already ${fresh.stock}. Nothing to change.`);
        setProduct(fresh);
        return;
      }
      if (!window.confirm(`${fresh.name}: change stock from ${fresh.stock} to ${n} (${diff > 0 ? '+' : ''}${diff}) for "${reason}"?`)) return;
      await db.adjustStock({ productId: product.id, change: diff, reason, note });
      setMsg(`${fresh.name}: stock is now ${n} (${diff > 0 ? '+' : ''}${diff}).`);
      setProduct(null);
      setCounted('');
      setNote('');
      await loadHistory();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <h2>Stock adjustment</h2>
      <p className="muted">
        Use this for damaged, lost or miscounted parts. Purchases go in <b>Purchases</b>; customer returns go in <b>Bills</b>.
      </p>

      {error && <p className="error">{error}</p>}
      {msg && <p className="ok">{msg}</p>}

      {!product ? (
        <>
          <input
            className="search"
            placeholder="Search the part to adjust..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="results">
            {results.map((p) => (
              <button key={p.id} className="result" onClick={() => pick(p)}>
                <span><b>{p.name}</b><br /><small>{p.part_no} · {p.brand}</small></span>
                <span className="right">Stock: {p.stock}</span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <div className="card">
          <h3>{product.name}</h3>
          <p className="muted">{product.part_no} · System stock: <b>{product.stock}</b></p>
          <div className="grid">
            <label>Actual stock counted
              <input type="number" min="0" value={counted} onChange={(e) => setCounted(e.target.value)} />
            </label>
            <label>Reason
              <select value={reason} onChange={(e) => setReason(e.target.value)}>
                {REASONS.map((r) => <option key={r}>{r}</option>)}
              </select>
            </label>
            <label>Note {reason === 'Other' ? '(required)' : '(optional)'}
              <input value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
          </div>
          <p>
            Change: <b className={change < 0 ? 'warn' : ''}>{change > 0 ? '+' : ''}{change}</b>
          </p>
          <div className="row">
            <button onClick={save} disabled={busy}>{busy ? 'Saving...' : 'Save adjustment'}</button>
            <button className="secondary" onClick={() => setProduct(null)}>Cancel</button>
          </div>
        </div>
      )}

      <h3>Recent adjustments</h3>
      {history.length === 0 ? (
        <p className="muted">No adjustments yet.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Part</th><th>Change</th><th>Stock after</th><th>Reason</th><th>Note</th></tr></thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.id}>
                  <td>{dateStr(h.adj_date)}</td>
                  <td>{h.products?.name} <small className="muted">{h.products?.part_no}</small></td>
                  <td className={h.qty_change < 0 ? 'warn' : ''}>{h.qty_change > 0 ? '+' : ''}{h.qty_change}</td>
                  <td>{h.stock_after}</td>
                  <td>{h.reason}</td>
                  <td>{h.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}