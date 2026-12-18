import { useEffect, useState, useCallback } from 'react';
import { db } from '../lib/db';

const EMPTY = {
  part_no: '', name: '', brand: '', category: '', vehicle_model: '',
  buy_price: '', sell_price: '', stock: '', gst_percent: '18', low_stock_limit: '5',
};

const FIELDS = [
  ['part_no', 'Part No', 'text'],
  ['name', 'Name', 'text'],
  ['brand', 'Brand', 'text'],
  ['category', 'Category', 'text'],
  ['vehicle_model', 'Vehicle Model', 'text'],
  ['buy_price', 'Buy Price (₹)', 'number'],
  ['sell_price', 'Sell Price (₹)', 'number'],
  ['stock', 'Stock', 'number'],
  ['gst_percent', 'GST %', 'number'],
  ['low_stock_limit', 'Low-stock limit', 'number'],
];

const money = (n) => '₹' + Number(n).toLocaleString('en-IN');

export default function Products() {
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [sort, setSort] = useState({ key: 'name', dir: 'asc' });

  const load = useCallback(async (term) => {
    try {
      setLoading(true);
      setError('');
      setProducts(await db.getProducts(term));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // search with a small delay so we do not call the database on every key press
  useEffect(() => {
    const t = setTimeout(() => load(search), 300);
    return () => clearTimeout(t);
  }, [search, load]);

  const openAdd = () => {
    setEditingId(null);
    setForm({ ...EMPTY });
    setError('');
  };

  const openEdit = (p) => {
    setEditingId(p.id);
    setForm({
      part_no: p.part_no, name: p.name, brand: p.brand || '', category: p.category || '',
      vehicle_model: p.vehicle_model || '', buy_price: p.buy_price, sell_price: p.sell_price,
      stock: p.stock, gst_percent: p.gst_percent, low_stock_limit: p.low_stock_limit,
    });
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closeForm = () => {
    setForm(null);
    setEditingId(null);
  };

  const save = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.part_no.trim() || !form.name.trim()) {
      setError('Part number and name are required.');
      return;
    }
    const payload = {
      part_no: form.part_no.trim(),
      name: form.name.trim(),
      brand: form.brand.trim(),
      category: form.category.trim(),
      vehicle_model: form.vehicle_model.trim(),
      buy_price: Number(form.buy_price) || 0,
      sell_price: Number(form.sell_price) || 0,
      stock: parseInt(form.stock, 10) || 0,
      gst_percent: Number(form.gst_percent) || 0,
      low_stock_limit: parseInt(form.low_stock_limit, 10) || 0,
    };
    if ([payload.buy_price, payload.sell_price, payload.stock, payload.gst_percent, payload.low_stock_limit].some((n) => n < 0)) {
      setError('Prices, stock and GST cannot be negative.');
      return;
    }
    try {
      setSaving(true);
      if (editingId) await db.updateProduct(editingId, payload);
      else await db.addProduct(payload);
      closeForm();
      await load(search);
    } catch (err) {
      setError(
        err.message.includes('products_part_no_key')
          ? 'This part number already exists. Use a different one.'
          : err.message
      );
    } finally {
      setSaving(false);
    }
  };

  const remove = async (p) => {
    if (!window.confirm(`Delete "${p.name}"?`)) return;
    try {
      await db.deleteProduct(p.id);
      await load(search);
    } catch (err) {
      setError(
        err.message.toLowerCase().includes('foreign key')
          ? 'This product is used in old bills, so it cannot be deleted. Set its stock to 0 instead.'
          : err.message
      );
    }
  };

  const isLow = (p) => p.stock <= p.low_stock_limit;
  const lowCount = products.filter(isLow).length;

  const toggleSort = (key) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }));

  const shown = [...(lowOnly ? products.filter(isLow) : products)].sort((a, b) => {
    const x = a[sort.key] ?? '';
    const y = b[sort.key] ?? '';
    const r =
      typeof x === 'number' && typeof y === 'number'
        ? x - y
        : String(x).localeCompare(String(y), undefined, { numeric: true });
    return sort.dir === 'asc' ? r : -r;
  });

  const th = (key, label) => (
    <th className="sortable" onClick={() => toggleSort(key)}>
      {label}{sort.key === key ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}
    </th>
  );

  const totalUnits = products.reduce((s, p) => s + p.stock, 0);
  const stockValue = products.reduce((s, p) => s + p.stock * p.buy_price, 0);

  return (
    <div className="page">
      <h2>Products</h2>

      <div className="toolbar">
        <input
          className="search"
          placeholder="Search name, part no, brand, vehicle..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <label className="check">
          <input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} />
          Low stock only
        </label>
        <button onClick={openAdd}>+ Add product</button>
      </div>

      <div className="cards">
        <div className="stat"><span>Products</span><b>{products.length}</b></div>
        <div className="stat"><span>Total units</span><b>{totalUnits}</b></div>
        <div className="stat"><span>Stock value (buy)</span><b>{money(Math.round(stockValue))}</b></div>
        <div className="stat"><span>Low stock</span><b className={lowCount ? 'warn' : ''}>{lowCount}</b></div>
      </div>

      {error && <p className="error">{error}</p>}

      {form && (
        <form className="card" onSubmit={save}>
          <h3>{editingId ? 'Edit product' : 'Add product'}</h3>
          <div className="grid">
            {FIELDS.map(([key, label, type]) => (
              <label key={key}>
                {label}
                <input
                  type={type}
                  step={type === 'number' ? 'any' : undefined}
                  min={type === 'number' ? '0' : undefined}
                  value={form[key]}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                />
              </label>
            ))}
          </div>
          <div className="row">
            <button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
            <button type="button" className="secondary" onClick={closeForm}>Cancel</button>
          </div>
        </form>
      )}

      {loading ? (
        <p>Loading...</p>
      ) : shown.length === 0 ? (
        <p>No products found.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {th('part_no', 'Part No')}{th('name', 'Name')}{th('brand', 'Brand')}{th('vehicle_model', 'Vehicle')}
                {th('buy_price', 'Buy')}{th('sell_price', 'Sell')}{th('stock', 'Stock')}<th></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => (
                <tr key={p.id} className={isLow(p) ? 'low' : ''}>
                  <td>{p.part_no}</td>
                  <td>{p.name}</td>
                  <td>{p.brand}</td>
                  <td>{p.vehicle_model}</td>
                  <td>{money(p.buy_price)}</td>
                  <td>{money(p.sell_price)}</td>
                  <td>{p.stock}{isLow(p) && <span className="badge">LOW</span>}</td>
                  <td className="actions">
                    <button onClick={() => openEdit(p)}>Edit</button>
                    <button className="danger" onClick={() => remove(p)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}