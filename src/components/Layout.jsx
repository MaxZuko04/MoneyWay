import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Wallet, ShoppingBag, PiggyBank, Target, CalendarClock, BarChart3, Settings, Plus, MoreHorizontal, CloudOff, Cloud, Lock,
} from 'lucide-react';
import { useData } from '../store/DataProvider';
import { useAuth } from '../store/AuthProvider';
import TransactionForm from './TransactionForm';
import { Modal } from './ui';

export const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/expenses', label: 'Expenses', icon: ShoppingBag },
  { to: '/income', label: 'Income', icon: Wallet },
  { to: '/budget', label: 'Budget', icon: PiggyBank },
  { to: '/goals', label: 'Savings goals', icon: Target },
  { to: '/bills', label: 'Bills', icon: CalendarClock },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
];
const MOBILE_MAIN = ['/', '/expenses', '/budget'];

function Toast() {
  const { toast, setToast } = useData();
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), toast.kind === 'error' ? 6000 : 2200);
    return () => clearTimeout(t);
  }, [toast, setToast]);
  if (!toast) return null;
  return (
    <div className="fixed inset-x-0 bottom-24 z-[60] flex justify-center px-4 md:bottom-6" role="status">
      <div className={`rounded-xl px-4 py-2.5 text-sm font-medium text-white shadow-lg ${toast.kind === 'error' ? 'bg-red-600' : 'bg-slate-900 dark:bg-slate-700'}`}>
        {toast.message}
      </div>
    </div>
  );
}

export default function Layout() {
  const { cloud, user, pinSet, lock } = useAuth();
  const [adding, setAdding] = useState(false);
  const [more, setMore] = useState(false);
  const location = useLocation();
  useEffect(() => { setMore(false); window.scrollTo(0, 0); }, [location.pathname]);
  const defaultType = location.pathname.startsWith('/income') ? 'income' : 'expense';

  const link = (n, compact) => (
    <NavLink key={n.to} to={n.to} end={n.end}
      className={({ isActive }) => compact
        ? `flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${isActive ? 'text-brand-600 dark:text-brand-300' : 'muted'}`
        : `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${isActive ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-200' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5'}`}>
      <n.icon size={compact ? 22 : 18} />{compact ? n.label.split(' ')[0] : n.label}
    </NavLink>
  );

  return (
    <div className="min-h-screen md:flex">
      {/* Desktop sidebar */}
      <aside className="no-print sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-slate-200/70 bg-white px-3 py-5 dark:border-white/10 dark:bg-[#121a17] md:flex">
        <div className="mb-6 flex items-center gap-2 px-2">
          <img src="./icon.svg" alt="" className="h-8 w-8" />
          <span className="text-lg font-extrabold tracking-tight">Finance</span>
        </div>
        <button className="btn-primary mb-4" onClick={() => setAdding(true)}><Plus size={18} /> Add transaction</button>
        <nav className="flex flex-col gap-0.5">{NAV.map((n) => link(n))}</nav>
        <div className="mt-auto space-y-2 px-2 text-xs muted">
          <div className="flex items-center gap-1.5">
            {cloud ? <Cloud size={14} /> : <CloudOff size={14} />}
            <span className="truncate">{cloud ? user?.email : 'Saved on this device only'}</span>
          </div>
          {pinSet && <button className="flex items-center gap-1.5 hover:underline" onClick={lock}><Lock size={14} /> Lock now</button>}
        </div>
      </aside>

      <main className="mx-auto w-full max-w-5xl px-4 pb-28 pt-5 sm:px-6 md:pb-10 md:pt-8">
        <Outlet />
      </main>

      {/* Mobile bottom bar */}
      <nav className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/70 bg-white/95 backdrop-blur pb-safe dark:border-white/10 dark:bg-[#121a17]/95 md:hidden">
        <div className="mx-auto flex max-w-lg items-end">
          {NAV.filter((n) => MOBILE_MAIN.includes(n.to)).slice(0, 2).map((n) => link(n, true))}
          <div className="flex flex-1 justify-center">
            <button onClick={() => setAdding(true)} aria-label="Add transaction"
              className="-mt-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-lg shadow-brand-600/30 active:scale-95">
              <Plus size={28} />
            </button>
          </div>
          {link(NAV.find((n) => n.to === '/budget'), true)}
          <button onClick={() => setMore(true)} className="flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-semibold muted">
            <MoreHorizontal size={22} />More
          </button>
        </div>
      </nav>

      <Modal open={more} onClose={() => setMore(false)} title="Menu">
        <nav className="grid grid-cols-2 gap-2 pb-2">
          {NAV.filter((n) => !MOBILE_MAIN.includes(n.to)).map((n) => (
            <NavLink key={n.to} to={n.to} className="flex items-center gap-3 rounded-2xl bg-slate-50 p-4 font-semibold dark:bg-white/5">
              <n.icon size={20} className="text-brand-600 dark:text-brand-300" />{n.label}
            </NavLink>
          ))}
          {pinSet && (
            <button onClick={lock} className="flex items-center gap-3 rounded-2xl bg-slate-50 p-4 font-semibold dark:bg-white/5">
              <Lock size={20} className="text-brand-600 dark:text-brand-300" />Lock now
            </button>
          )}
        </nav>
      </Modal>

      <TransactionForm open={adding} onClose={() => setAdding(false)} defaultType={defaultType} />
      <Toast />
    </div>
  );
}
