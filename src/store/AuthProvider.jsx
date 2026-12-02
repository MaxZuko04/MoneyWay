import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signInWithPopup, GoogleAuthProvider, sendPasswordResetEmail, signOut,
} from 'firebase/auth';
import { auth, cloudEnabled } from '../lib/firebase';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

// A PIN is set per device (stored as a salted SHA-256 hash in this browser only).
const PIN_KEY = 'finance:pin';
async function hashPin(pin, salt) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${pin}`));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
const readPin = () => { try { return JSON.parse(localStorage.getItem(PIN_KEY)); } catch { return null; } };

export function AuthProvider({ children }) {
  const [user, setUser] = useState(cloudEnabled ? undefined : { uid: 'local', local: true });
  const [pinSet, setPinSet] = useState(Boolean(readPin()));
  const [locked, setLocked] = useState(Boolean(readPin()));
  const lastActive = useRef(Date.now());
  const autoLockMinutes = useRef(10);

  useEffect(() => {
    if (!cloudEnabled) return undefined;
    return onAuthStateChanged(auth, (u) => setUser(u ? { uid: u.uid, email: u.email, name: u.displayName } : null));
  }, []);

  const logout = useCallback(async () => {
    if (cloudEnabled) await signOut(auth);
  }, []);

  // Auto-lock / auto-logout after inactivity.
  useEffect(() => {
    const mark = () => { lastActive.current = Date.now(); };
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, mark, { passive: true }));
    const check = () => {
      const mins = autoLockMinutes.current;
      if (!mins || Date.now() - lastActive.current < mins * 60000) return;
      if (readPin()) setLocked(true);
      else if (cloudEnabled && auth.currentUser) signOut(auth);
      lastActive.current = Date.now();
    };
    const timer = setInterval(check, 15000);
    const onVisible = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      events.forEach((e) => window.removeEventListener(e, mark));
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const value = {
    cloud: cloudEnabled,
    user,
    loading: user === undefined,
    locked: locked && pinSet,
    pinSet,
    setAutoLockMinutes: (m) => { autoLockMinutes.current = Number(m) || 0; },
    login: (email, pw) => signInWithEmailAndPassword(auth, email, pw),
    register: (email, pw) => createUserWithEmailAndPassword(auth, email, pw),
    loginGoogle: () => signInWithPopup(auth, new GoogleAuthProvider()),
    resetPassword: (email) => sendPasswordResetEmail(auth, email),
    logout,
    async setPin(pin) {
      if (!pin) { localStorage.removeItem(PIN_KEY); setPinSet(false); setLocked(false); return; }
      const salt = crypto.getRandomValues(new Uint32Array(2)).join('');
      localStorage.setItem(PIN_KEY, JSON.stringify({ salt, hash: await hashPin(pin, salt) }));
      setPinSet(true);
    },
    async unlock(pin) {
      const stored = readPin();
      if (!stored) { setLocked(false); return true; }
      const ok = (await hashPin(pin, stored.salt)) === stored.hash;
      if (ok) { setLocked(false); lastActive.current = Date.now(); }
      return ok;
    },
    lock: () => setLocked(true),
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
