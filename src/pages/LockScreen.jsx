import { useEffect, useState } from 'react';
import { Lock, Delete } from 'lucide-react';
import { useAuth } from '../store/AuthProvider';

export default function LockScreen() {
  const { unlock, cloud, logout, setPin } = useAuth();
  const [pin, setPinValue] = useState('');
  const [error, setError] = useState(false);

  const press = async (d) => {
    const next = (pin + d).slice(0, 8);
    setPinValue(next); setError(false);
    if (next.length >= 4) {
      const ok = await unlock(next);
      if (ok) return;
      if (next.length === 8) { setError(true); setPinValue(''); }
    }
  };
  const tryUnlock = async () => {
    if (!(await unlock(pin))) { setError(true); setPinValue(''); }
  };
  useEffect(() => {
    const onKey = (e) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') setPinValue((p) => p.slice(0, -1));
      else if (e.key === 'Enter') tryUnlock();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const forgot = async () => {
    if (cloud) {
      if (!confirm('Sign out and remove the PIN on this device? You will sign in again with your password.')) return;
      await setPin(null); await logout();
    } else if (confirm('Remove the PIN on this device? Your data stays. You can set a new PIN in Settings.')) {
      await setPin(null);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 p-6">
      <div className="flex flex-col items-center gap-2">
        <div className="rounded-2xl bg-brand-50 p-3 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300"><Lock size={28} /></div>
        <h1 className="text-xl font-bold">Enter PIN</h1>
        <div className={`flex h-4 gap-2 ${error ? 'animate-pulse' : ''}`}>
          {Array.from({ length: Math.max(4, pin.length) }, (_, i) => (
            <span key={i} className={`h-3 w-3 rounded-full ${i < pin.length ? 'bg-brand-600 dark:bg-brand-300' : 'bg-slate-300 dark:bg-white/20'}`} />
          ))}
        </div>
        <p className="h-5 text-sm text-red-600">{error && 'Wrong PIN'}</p>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
          <button key={d} onClick={() => press(String(d))} className="h-16 w-16 rounded-2xl bg-white text-2xl font-semibold shadow-sm ring-1 ring-slate-900/5 active:scale-95 dark:bg-white/10">{d}</button>
        ))}
        <button onClick={tryUnlock} className="h-16 w-16 rounded-2xl text-sm font-semibold muted">OK</button>
        <button onClick={() => press('0')} className="h-16 w-16 rounded-2xl bg-white text-2xl font-semibold shadow-sm ring-1 ring-slate-900/5 active:scale-95 dark:bg-white/10">0</button>
        <button onClick={() => setPinValue(pin.slice(0, -1))} className="flex h-16 w-16 items-center justify-center rounded-2xl muted" aria-label="Delete digit"><Delete size={22} /></button>
      </div>
      <button className="text-sm muted underline" onClick={forgot}>Forgot PIN?</button>
    </div>
  );
}
