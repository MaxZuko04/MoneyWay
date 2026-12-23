import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { COLLECTIONS, createFirestoreAdapter, createLocalAdapter } from './adapters';
import { useAuth } from './AuthProvider';
import { DEFAULT_CATEGORIES, DEFAULT_SETTINGS } from '../lib/defaults';
import { addMonths, currentMonth, dateInMonth, round2, setCurrency, today, uid } from '../lib/format';

const DataContext = createContext(null);
export const useData = () => useContext(DataContext);

const empty = Object.fromEntries(COLLECTIONS.map((c) => [c, null]));

export function DataProvider({ children }) {
  const { user } = useAuth();
  const [raw, setRaw] = useState(empty);
  const [synced, setSynced] = useState({});
  const [toast, setToast] = useState(null);
  const adapterRef = useRef(null);
  const seeded = useRef(false);

  const notify = useCallback((message, kind = 'info') => {
    setToast({ message, kind, id: Date.now() });
  }, []);

  // Connect to the right storage whenever the signed-in user changes.
  useEffect(() => {
    setRaw(empty); setSynced({}); seeded.current = false;
    if (!user) return undefined;
    const adapter = user.local ? createLocalAdapter('local') : createFirestoreAdapter(user.uid);
    adapterRef.current = adapter;
    const unsubs = COLLECTIONS.map((col) => adapter.subscribe(
      col,
      (records, meta) => {
        setRaw((r) => ({ ...r, [col]: records }));
        if (!meta?.fromCache) setSynced((s) => (s[col] ? s : { ...s, [col]: true }));
      },
      (err) => notify(`Sync error: ${err.message}`, 'error'),
    ));
    return () => unsubs.forEach((u) => u());
  }, [user, notify]);

  // Writes are not awaited by the UI: with the offline cache they finish locally at once
  // and reach the cloud when there is a connection.
  const run = useCallback((fn) => {
    const a = adapterRef.current;
    if (!a) return Promise.resolve();
    return Promise.resolve(fn(a)).catch((e) => { console.error(e); notify(`Could not save: ${e.message}`, 'error'); });
  }, [notify]);

  const ready = COLLECTIONS.every((c) => raw[c] !== null);
  const fullySynced = COLLECTIONS.every((c) => synced[c]);

  // First run: add default categories and settings.
  useEffect(() => {
    if (!ready || !fullySynced || seeded.current) return;
    seeded.current = true;
    if (raw.categories.length === 0) run((a) => a.putMany('categories', DEFAULT_CATEGORIES));
    if (!raw.meta.find((m) => m.id === 'settings')) run((a) => a.put('meta', DEFAULT_SETTINGS));
  }, [ready, fullySynced, raw, run]);

  const data = useMemo(() => {
    if (!ready) return null;
    const settings = { ...DEFAULT_SETTINGS, ...(raw.meta.find((m) => m.id === 'settings') || {}) };
    const categories = [...raw.categories].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name));
    const catMap = Object.fromEntries(categories.map((c) => [c.id, c]));
    const transactions = [...raw.transactions].sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
    const budgets = Object.fromEntries(raw.budgets.map((b) => [b.id, b]));
    return {
      settings, categories, catMap, transactions, budgets,
      goals: [...raw.goals].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)),
      bills: [...raw.bills].sort((a, b) => a.dueDay - b.dueDay),
      recurring: raw.recurring,
    };
  }, [raw, ready]);

  useEffect(() => { if (data) setCurrency(data.settings.currency); }, [data]);

  // Recurring income: add each month's entry once its day has come.
  // The id is fixed per month, so two devices can't create it twice.
  useEffect(() => {
    if (!data || !fullySynced) return;
    const now = currentMonth();
    const todayDay = Number(today().slice(8, 10));
    const existing = new Set(data.transactions.map((t) => t.id));
    for (const r of data.recurring) {
      if (r.active === false) continue;
      const newTxns = [];
      let last = r.lastMonth || addMonths(r.startMonth || now, -1);
      for (let m = addMonths(last, 1); m <= now; m = addMonths(m, 1)) {
        if (m === now && todayDay < r.day) break;
        const id = `rec_${r.id}_${m}`;
        if (!existing.has(id)) {
          newTxns.push({
            id, type: r.type || 'income', amount: r.amount, date: dateInMonth(m, r.day), categoryId: r.categoryId,
            description: r.description, method: r.method || '', recurringId: r.id, createdAt: Date.now(),
          });
        }
        last = m;
      }
      if (last !== (r.lastMonth || null) && last >= (r.startMonth || '')) {
        run(async (a) => {
          if (newTxns.length) await a.putMany('transactions', newTxns);
          await a.put('recurring', { ...r, lastMonth: last });
        });
      }
    }
  }, [data, fullySynced, run]);

  const actions = useMemo(() => ({
    notify,
    saveTransaction(t) {
      const rec = { createdAt: Date.now(), ...t, id: t.id || uid(), amount: round2(t.amount) };
      run((a) => a.put('transactions', rec));
      return rec;
    },
    deleteTransaction: (id) => run((a) => a.remove('transactions', id)),
    restoreTransaction: (t) => run((a) => a.put('transactions', t)),

    saveCategory: (c) => run((a) => a.put('categories', { archived: false, ...c, id: c.id || uid() })),
    deleteCategory: (id) => run((a) => a.remove('categories', id)),
    saveCategoriesOrder: (cats) => run((a) => a.putMany('categories', cats.map((c, i) => ({ ...c, order: i })))),

    saveBudget: (month, limits, rollover = {}) => run((a) => a.put('budgets', { id: month, month, limits, rollover })),

    saveGoal: (g) => run((a) => a.put('goals', { createdAt: Date.now(), contributions: [], ...g, id: g.id || uid() })),
    deleteGoal: (id) => run((a) => a.remove('goals', id)),

    saveBill: (b) => run((a) => a.put('bills', { paid: {}, active: true, ...b, id: b.id || uid() })),
    deleteBill: (id) => run((a) => a.remove('bills', id)),
    markBillPaid(bill, period, date, amount = bill.amount) {
      const txn = {
        id: `bill_${bill.id}_${period}`, type: 'expense', amount: round2(amount), date, categoryId: bill.categoryId,
        description: bill.name, method: bill.method || '', billId: bill.id, createdAt: Date.now(),
      };
      run(async (a) => {
        await a.put('transactions', txn);
        await a.put('bills', { ...bill, paid: { ...(bill.paid || {}), [period]: txn.id } });
      });
    },
    unmarkBillPaid(bill, period) {
      const txnId = bill.paid?.[period];
      const paid = { ...(bill.paid || {}) }; delete paid[period];
      run(async (a) => {
        if (txnId) await a.remove('transactions', txnId);
        await a.put('bills', { ...bill, paid });
      });
    },

    saveRecurring: (r) => run((a) => a.put('recurring', { active: true, ...r, id: r.id || uid() })),
    deleteRecurring: (id) => run((a) => a.remove('recurring', id)),

    saveSettings: (patch) => run((a) => a.put('meta', { ...(data?.settings || DEFAULT_SETTINGS), ...patch, id: 'settings' })),

    /** Bulk import. Records with an existing id are replaced, so importing the same file twice adds nothing. */
    async importAll({ transactions = [], categories = [], budgets = [], goals = [], bills = [], recurring = [], settings }) {
      await run(async (a) => {
        if (categories.length) await a.putMany('categories', categories);
        if (budgets.length) await a.putMany('budgets', budgets);
        if (goals.length) await a.putMany('goals', goals);
        if (bills.length) await a.putMany('bills', bills);
        if (recurring.length) await a.putMany('recurring', recurring);
        if (transactions.length) await a.putMany('transactions', transactions);
        if (settings) await a.put('meta', { ...(data?.settings || DEFAULT_SETTINGS), ...settings, id: 'settings' });
      });
    },
    async deleteEverything() {
      await run(async (a) => {
        for (const col of COLLECTIONS) {
          const ids = (raw[col] || []).map((r) => r.id);
          if (ids.length) await a.removeMany(col, ids);
        }
      });
      seeded.current = false;
    },
  }), [run, notify, data, raw]);

  return (
    <DataContext.Provider value={{ data, ready: Boolean(data), synced: fullySynced, toast, setToast, ...actions }}>
      {children}
    </DataContext.Provider>
  );
}
