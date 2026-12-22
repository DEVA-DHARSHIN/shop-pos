import { useEffect, useState } from 'react';
import { HashRouter, Routes, Route, Link } from 'react-router-dom';
import { supabase } from './lib/supabaseClient';
import Login from './pages/Login';
import Billing from './pages/Billing';
import Bills from './pages/Bills';
import Products from './pages/Products';
import Purchases from './pages/Purchases';
import Stock from './pages/Stock';
import Customers from './pages/Customers';
import Reports from './pages/Reports';
import ImportProducts from './pages/ImportProducts';

export default function App() {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  if (loading) return <p>Loading...</p>;
  if (!session) return <Login />;

  return (
    <HashRouter>
      <nav className="nav">
        <Link to="/">Billing</Link>
        <Link to="/bills">Bills</Link>
        <Link to="/products">Products</Link>
        <Link to="/purchases">Purchases</Link>
        <Link to="/stock">Stock</Link>
        <Link to="/customers">Customers</Link>
        <Link to="/reports">Reports</Link>
        <Link to="/import">Import</Link>
        <span className="spacer" />
        <button className="secondary" onClick={() => supabase.auth.signOut()}>Logout</button>
      </nav>
      <Routes>
        <Route path="/" element={<Billing />} />
        <Route path="/bills" element={<Bills />} />
        <Route path="/products" element={<Products />} />
        <Route path="/purchases" element={<Purchases />} />
        <Route path="/stock" element={<Stock />} />
        <Route path="/customers" element={<Customers />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/import" element={<ImportProducts />} />
      </Routes>
    </HashRouter>
  );
}