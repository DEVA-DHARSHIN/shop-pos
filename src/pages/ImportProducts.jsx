import { useState } from 'react';
import Papa from 'papaparse';
import { db } from '../lib/db';

const COLS = [
  'part_no', 'name', 'brand', 'category', 'vehicle_model',
  'buy_price', 'sell_price', 'stock', 'gst_percent', 'low_stock_limit',
];

const TEMPLATE =
  COLS.join(',') + '\n' +
  'OIL-XYZ-100,Sample Engine Oil 1L,Castrol,Engine Oil,Universal,380,450,10,18,5\n';

function num(v, def) {
  const s = String(v ?? '').replace(/[₹,\s]/g, '');
  if (s === '') return def;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
}

function buildRows(data) {
  const rows = [];
  const errors = [];
  const seen = new Set();

  data.forEach((r, i) => {
    const line = i + 2; // row 1 is the heading
    const part_no = String(r.part_no ?? '').trim();
    const name = String(r.name ?? '').trim();
    if (!part_no || !name) {
      errors.push(`Row ${line}: part_no and name are required`);
      return;
    }
    if (seen.has(part_no.toLowerCase())) {
      errors.push(`Row ${line}: part_no "${part_no}" is repeated in the file`);
      return;
    }
    seen.add(part_no.toLowerCase());

    const row = {
      part_no,
      name,
      brand: String(r.brand ?? '').trim(),
      category: String(r.category ?? '').trim(),
      vehicle_model: String(r.vehicle_model ?? '').trim(),
      buy_price: num(r.buy_price, 0),
      sell_price: num(r.sell_price, 0),
      stock: num(r.stock, 0),
      gst_percent: num(r.gst_percent, 18),
      low_stock_limit: num(r.low_stock_limit, 5),
    };

    const bad = ['buy_price', 'sell_price', 'stock', 'gst_percent', 'low_stock_limit']
      .filter((k) => Number.isNaN(row[k]));
    if (bad.length) {
      errors.push(`Row ${line} (${part_no}): invalid number in ${bad.join(', ')}`);
      return;
    }
    if (!Number.isInteger(row.stock) || !Number.isInteger(row.low_stock_limit)) {
      errors.push(`Row ${line} (${part_no}): stock and low_stock_limit must be whole numbers`);
      return;
    }
    rows.push(row);
  });

  return { rows, errors };
}

export default function ImportProducts() {
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState([]);
  const [errors, setErrors] = useState([]);
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState('');
  const [fatal, setFatal] = useState('');

  const downloadTemplate = () => {
    const blob = new Blob([TEMPLATE], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'products-template.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const onFile = (e) => {
    const file = e.target.files[0];
    setRows([]); setErrors([]); setMessage(''); setFatal('');
    if (!file) return;
    setFileName(file.name);

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.replace(/^\uFEFF/, '').trim().toLowerCase(),
      complete: ({ data, meta }) => {
        const fields = meta.fields || [];
        const missing = ['part_no', 'name'].filter((c) => !fields.includes(c));
        if (missing.length) {
          setFatal(`Missing column heading(s): ${missing.join(', ')}. Use the template headings exactly.`);
          return;
        }
        const result = buildRows(data);
        setRows(result.rows);
        setErrors(result.errors);
      },
      error: (err) => setFatal(err.message),
    });
  };

  const runImport = async () => {
    if (!rows.length) return;
    if (!window.confirm(`Import ${rows.length} products? Existing part numbers will be overwritten.`)) return;
    try {
      setImporting(true);
      setFatal('');
      await db.importProducts(rows);
      setMessage(`Done. ${rows.length} products imported or updated.`);
      setRows([]);
      setFileName('');
    } catch (err) {
      setFatal(err.message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="page">
      <h2>Import products (CSV)</h2>
      <p className="muted">
        Columns: {COLS.join(', ')}. New part numbers are added; existing part numbers are
        <b> updated (price and stock overwritten)</b>.
      </p>

      <div className="row">
        <button className="secondary" onClick={downloadTemplate}>Download template</button>
        <input type="file" accept=".csv,text/csv" onChange={onFile} />
      </div>

      {fatal && <p className="error">{fatal}</p>}
      {message && <p className="ok">{message}</p>}

      {fileName && !fatal && (
        <div className="card">
          <p><b>{fileName}</b></p>
          <p>{rows.length} valid rows ready · {errors.length} rows with problems</p>
          {errors.length > 0 && (
            <ul className="error-list">
              {errors.slice(0, 30).map((er) => <li key={er}>{er}</li>)}
              {errors.length > 30 && <li>...and {errors.length - 30} more</li>}
            </ul>
          )}
          {rows.length > 0 && (
            <>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Part No</th><th>Name</th><th>Sell</th><th>Stock</th></tr></thead>
                  <tbody>
                    {rows.slice(0, 5).map((r) => (
                      <tr key={r.part_no}><td>{r.part_no}</td><td>{r.name}</td><td>{r.sell_price}</td><td>{r.stock}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="muted">Showing first 5 rows as a preview.</p>
              <div className="row">
                <button onClick={runImport} disabled={importing}>
                  {importing ? 'Importing...' : `Import ${rows.length} products`}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}