import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, Link, Outlet } from 'react-router-dom';
import { useAuth } from './auth/AuthContext';
import AuthPage from './pages/AuthPage';
import Dashboard from './pages/Dashboard';
import Logo from './components/Logo';

// Lazy so Recharts (via LatencyChart) ships in its own chunk, loaded only on a monitor page.
const MonitorDetail = lazy(() => import('./pages/MonitorDetail'));

function ProtectedLayout() {
  const { user, checking, logout } = useAuth();
  if (checking) return <div className="center muted">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;

  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand"><Logo /> PulseBoard</Link>
        <div className="topbar-right">
          <span className="muted">{user.name}</span>
          <button className="btn ghost small" onClick={logout}>Log out</button>
        </div>
      </header>
      <main className="container">
        <Outlet />
      </main>
    </>
  );
}

function GuestOnly({ children }) {
  const { user, checking } = useAuth();
  if (checking) return null;
  return user ? <Navigate to="/" replace /> : children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<GuestOnly><AuthPage mode="login" /></GuestOnly>} />
      <Route path="/register" element={<GuestOnly><AuthPage mode="register" /></GuestOnly>} />
      <Route element={<ProtectedLayout />}>
        <Route path="/" element={<Dashboard />} />
        <Route
          path="/monitors/:id"
          element={<Suspense fallback={<div className="center muted">Loading…</div>}><MonitorDetail /></Suspense>}
        />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
