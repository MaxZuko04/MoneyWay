// Storage adapters share one interface so the rest of the app doesn't care where data lives:
//   subscribe(col, cb) -> unsubscribe   cb receives an array of records
//   put(col, record)                     insert or replace by record.id
//   putMany(col, records)
//   remove(col, id)
//   removeMany(col, ids)
import { collection, doc, onSnapshot, setDoc, deleteDoc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';

export const COLLECTIONS = ['meta', 'categories', 'transactions', 'budgets', 'goals', 'bills', 'recurring'];

const strip = (obj) => JSON.parse(JSON.stringify(obj)); // drop undefined values (Firestore rejects them)

// ---------- This device only (localStorage) ----------
export function createLocalAdapter(namespace = 'local') {
  const key = (col) => `finance:${namespace}:${col}`;
  const listeners = {};
  const read = (col) => {
    try { return JSON.parse(localStorage.getItem(key(col))) || {}; } catch { return {}; }
  };
  const write = (col, map) => {
    try {
      localStorage.setItem(key(col), JSON.stringify(map));
    } catch (e) {
      alert('Storage is full on this device. Remove receipt photos or export a backup.');
      throw e;
    }
    (listeners[col] || []).forEach((cb) => cb(Object.values(map)));
  };
  // Keep other open tabs in sync.
  window.addEventListener('storage', (e) => {
    const col = COLLECTIONS.find((c) => e.key === key(c));
    if (col) (listeners[col] || []).forEach((cb) => cb(Object.values(read(col))));
  });
  return {
    subscribe(col, cb) {
      (listeners[col] ||= []).push(cb);
      cb(Object.values(read(col)));
      return () => { listeners[col] = listeners[col].filter((f) => f !== cb); };
    },
    async put(col, rec) { const m = read(col); m[rec.id] = strip(rec); write(col, m); },
    async putMany(col, recs) { const m = read(col); recs.forEach((r) => { m[r.id] = strip(r); }); write(col, m); },
    async remove(col, id) { const m = read(col); delete m[id]; write(col, m); },
    async removeMany(col, ids) { const m = read(col); ids.forEach((id) => delete m[id]); write(col, m); },
  };
}

// ---------- Cloud (Firestore, synced across devices) ----------
export function createFirestoreAdapter(uid) {
  const colRef = (col) => collection(db, 'users', uid, col);
  const chunks = (arr, n = 400) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));
  return {
    subscribe(col, cb, onError) {
      return onSnapshot(
        colRef(col),
        { includeMetadataChanges: true },
        (snap) => cb(snap.docs.map((d) => ({ ...d.data(), id: d.id })), { fromCache: snap.metadata.fromCache }),
        onError,
      );
    },
    put: (col, rec) => setDoc(doc(colRef(col), rec.id), strip(rec)),
    async putMany(col, recs) {
      for (const part of chunks(recs)) {
        const b = writeBatch(db);
        part.forEach((r) => b.set(doc(colRef(col), r.id), strip(r)));
        await b.commit();
      }
    },
    remove: (col, id) => deleteDoc(doc(colRef(col), id)),
    async removeMany(col, ids) {
      for (const part of chunks(ids)) {
        const b = writeBatch(db);
        part.forEach((id) => b.delete(doc(colRef(col), id)));
        await b.commit();
      }
    },
  };
}
