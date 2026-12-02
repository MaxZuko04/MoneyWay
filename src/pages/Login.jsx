import { useState } from 'react';
import { useAuth } from '../store/AuthProvider';

const friendly = (e) => {
  const code = e?.code || '';
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) return 'Wrong email or password.';
  if (code.includes('email-already-in-use')) return 'That email already has an account. Sign in instead.';
  if (code.includes('weak-password')) return 'Use a password of at least 6 characters.';
  if (code.includes('too-many-requests')) return 'Too many attempts. Wait a moment and try again.';
  if (code.includes('popup-closed')) return '';
  if (code.includes('network')) return 'No internet connection.';
  return e?.message || 'Something went wrong.';
};

export default function Login() {
  const { login, register, loginGoogle, resetPassword } = useAuth();
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const go = async (fn) => {
    setBusy(true); setMsg('');
    try { await fn(); } catch (e) { setMsg(friendly(e)); } finally { setBusy(false); }
  };
  const submit = (e) => {
    e.preventDefault();
    if (mode === 'reset') return go(async () => { await resetPassword(email); setMsg('Reset link sent. Check your email.'); });
    return go(() => (mode === 'login' ? login(email, pw) : register(email, pw)));
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <img src="./icon.svg" alt="" className="mb-3 h-16 w-16" />
          <h1 className="text-2xl font-extrabold tracking-tight">Finance</h1>
          <p className="text-sm muted">Your personal budget, on every device.</p>
        </div>
        <form onSubmit={submit} className="card space-y-3">
          <input className="input" type="email" placeholder="Email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          {mode !== 'reset' && (
            <input className="input" type="password" placeholder="Password" required minLength={6}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={pw} onChange={(e) => setPw(e.target.value)} />
          )}
          {msg && <p className="text-sm font-medium text-red-600 dark:text-red-400">{msg}</p>}
          <button className="btn-primary w-full" disabled={busy}>
            {mode === 'login' ? 'Sign in' : mode === 'register' ? 'Create account' : 'Send reset link'}
          </button>
          {mode !== 'reset' && (
            <>
              <div className="flex items-center gap-3 text-xs muted"><span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />or<span className="h-px flex-1 bg-slate-200 dark:bg-white/10" /></div>
              <button type="button" className="btn-secondary w-full" disabled={busy} onClick={() => go(loginGoogle)}>Continue with Google</button>
            </>
          )}
          <div className="flex justify-between pt-1 text-sm">
            <button type="button" className="font-semibold text-brand-600 dark:text-brand-300" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setMsg(''); }}>
              {mode === 'login' ? 'Create account' : 'Back to sign in'}
            </button>
            {mode === 'login' && <button type="button" className="muted" onClick={() => { setMode('reset'); setMsg(''); }}>Forgot password?</button>}
          </div>
        </form>
      </div>
    </div>
  );
}
