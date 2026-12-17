import { useEffect, useState } from 'react';
import { HashRouter, Routes, Route, Link } from 'react-router-dom';
import { supabase } from './lib/supabaseClient';
import Login from './pages/Login';

function Home() {
  return <p>Logged in. Screens will appear here.</p>;
}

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
      <nav style={{ display: 'flex', gap: 12, padding: 8 }}>
        <Link to="/">Home</Link>
        <button onClick={() => supabase.auth.signOut()}>Logout</button>
      </nav>
      <Routes>
        <Route path="/" element={<Home />} />
      </Routes>
    </HashRouter>
  );
}