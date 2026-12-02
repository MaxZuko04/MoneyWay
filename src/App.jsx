import { lazy, Suspense, useEffect } from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './store/AuthProvider';
import { DataProvider, useData } from './store/DataProvider';
import Layout from './components/Layout';
import Login from './pages/Login';
import LockScreen from './pages/LockScreen';
import Dashboard from './pages/Dashboard';
import Transactions from './pages/Transactions';
import Budget from './pages/Budget';
import Goals from './pages/Goals';
import Bills from './pages/Bills';
const Reports = lazy(() => import('./pages/Reports'));
const Settings = lazy(() => import('./pages/Settings'));

function Splash() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <img src="./icon.svg" alt="Loading" className="h-14 w-14 animate-pulse" />
    </div>
  );
}

function useTheme(theme) {
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme !== 'light' && mq.matches);
      document.documentElement.classList.toggle('dark', dark);
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#121a17' : '#1f5c4a');
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
}

function Shell() {
  const { user, loading, locked, setAutoLockMinutes } = useAuth();
  const { data } = useData();
  useTheme(data?.settings.theme ?? localStorage.getItem('finance:theme') ?? 'system');
  useEffect(() => {
    if (!data) return;
    setAutoLockMinutes(data.settings.autoLockMinutes);
    localStorage.setItem('finance:theme', data.settings.theme);
  }, [data, setAutoLockMinutes]);

  if (loading) return <Splash />;
  if (!user) return <Login />;
  if (locked) return <LockScreen />;
  if (!data) return <Splash />;
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="expenses" element={<Transactions type="expense" />} />
          <Route path="income" element={<Transactions type="income" />} />
          <Route path="budget" element={<Budget />} />
          <Route path="goals" element={<Goals />} />
          <Route path="bills" element={<Bills />} />
          <Route path="reports" element={<Suspense fallback={null}><Reports /></Suspense>} />
          <Route path="settings" element={<Suspense fallback={null}><Settings /></Suspense>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <DataProvider>
        <Shell />
      </DataProvider>
    </AuthProvider>
  );
}
