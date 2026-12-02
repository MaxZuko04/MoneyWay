import { useMemo, useState } from 'react';
import { Plus, Search, SlidersHorizontal, Repeat, Trash2, Wallet, ShoppingBag } from 'lucide-react';
import { useData } from '../store/DataProvider';
import { PageHeader, MonthPicker, Segmented, Empty, Modal, Field, Dot } from '../components/ui';
import TransactionList from '../components/TransactionList';
import TransactionForm from '../components/TransactionForm';
import { PAYMENT_METHODS } from '../lib/defaults';
import { addMonths, currentMonth, monthLabel, monthOf, money, round2 } from '../lib/format';
import { summarize } from '../lib/calc';

function RecurringPanel({ type }) {
  const { data, saveRecurring, deleteRecurring } = useData();
  const [edit, setEdit] = useState(null);
  const items = data.recurring.filter((r) => (r.type || 'income') === type);
  if (!items.length && type === 'expense') return null;
  return (
    <section className="card">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-bold"><Repeat size={16} /> Monthly repeats</h2>
      </div>
      {items.length === 0 ? (
        <p className="text-sm muted">Tick “Repeat every month” when adding income (for example your allowance) and it will be added for you each month.</p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-white/5">
          {items.map((r) => (
            <li key={r.id} className="flex items-center gap-3 py-2 text-sm">
              <Dot color={data.catMap[r.categoryId]?.color} />
              <button className="min-w-0 flex-1 text-left" onClick={() => setEdit({ ...r, amount: String(r.amount) })}>
                <div className="truncate font-medium">{r.description}</div>
                <div className="text-xs muted">Day {r.day} of every month{r.active === false && ' · paused'}</div>
              </button>
              <span className="font-semibold tabular">{money(r.amount)}</span>
            </li>
          ))}
        </ul>
      )}
      <Modal open={Boolean(edit)} onClose={() => setEdit(null)} title="Monthly repeat"
        footer={edit && <>
          <button className="btn-danger" onClick={() => { deleteRecurring(edit.id); setEdit(null); }}><Trash2 size={16} /> Delete</button>
          <button className="btn-secondary ml-auto" onClick={() => setEdit(null)}>Cancel</button>
          <button className="btn-primary" onClick={() => {
            saveRecurring({ ...edit, amount: round2(edit.amount), day: Math.min(31, Math.max(1, Number(edit.day) || 1)) }); setEdit(null);
          }}>Save</button>
        </>}>
        {edit && (
          <div className="space-y-3">
            <Field label="Description"><input className="input" value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Amount"><input className="input" inputMode="decimal" value={edit.amount} onChange={(e) => setEdit({ ...edit, amount: e.target.value })} /></Field>
              <Field label="Day of month"><input className="input" type="number" min="1" max="31" value={edit.day} onChange={(e) => setEdit({ ...edit, day: e.target.value })} /></Field>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={edit.active !== false} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} />
              Active (untick to pause)
            </label>
            <p className="text-xs muted">Changes apply from the next entry. Entries already added stay as they are.</p>
          </div>
        )}
      </Modal>
    </section>
  );
}

export default function Transactions({ type }) {
  const { data } = useData();
  const [month, setMonth] = useState(currentMonth());
  const [period, setPeriod] = useState('month');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [method, setMethod] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [editing, setEditing] = useState(null);
  const [adding, setAdding] = useState(false);
  const isIncome = type === 'income';

  const cats = data.categories.filter((c) => (isIncome ? true : c.kind === 'expense'));
  const items = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return data.transactions.filter((t) => {
      if (t.type !== type) return false;
      if (period === 'month' && monthOf(t.date) !== month) return false;
      if (period === 'range' && ((from && t.date < from) || (to && t.date > to))) return false;
      if (cat && t.categoryId !== cat) return false;
      if (method && t.method !== method) return false;
      if (needle && !`${t.description} ${data.catMap[t.categoryId]?.name || ''}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [data, type, period, month, from, to, cat, method, q]);

  const stats = summarize(items, data.catMap);
  const total = isIncome ? stats.income : stats.spent;
  const breakdown = Object.entries(isIncome ? stats.incomeBySource : items.reduce((m, t) => ({ ...m, [t.categoryId]: (m[t.categoryId] || 0) + t.amount }), {}))
    .sort((a, b) => b[1] - a[1]);

  // Income history: last 6 months.
  const history = useMemo(() => {
    if (!isIncome) return [];
    const months = Array.from({ length: 6 }, (_, i) => addMonths(month, i - 5));
    return months.map((m) => ({ m, v: summarize(data.transactions.filter((t) => monthOf(t.date) === m), data.catMap).income }));
  }, [data, month, isIncome]);
  const maxHist = Math.max(1, ...history.map((h) => h.v));
  const filtersOn = Boolean(cat || method || q || period === 'range' || period === 'all');

  return (
    <div className="space-y-5">
      <PageHeader title={isIncome ? 'Income' : 'Expenses'} subtitle={isIncome ? 'Money coming in, and paybacks from friends' : 'Every ringgit you spend, by category'}>
        <button className="btn-primary" onClick={() => setAdding(true)}><Plus size={18} /> Add {isIncome ? 'income' : 'expense'}</button>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-2">
        <Segmented value={period} onChange={setPeriod} options={[{ value: 'month', label: 'Month' }, { value: 'range', label: 'Dates' }, { value: 'all', label: 'All' }]} />
        {period === 'month' && <MonthPicker month={month} onChange={setMonth} />}
        {period === 'range' && (
          <div className="flex items-center gap-2">
            <input type="date" className="input !w-auto !py-2" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" />
            <span className="muted">to</span>
            <input type="date" className="input !w-auto !py-2" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" />
          </div>
        )}
      </div>

      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 muted" />
          <input className="input !pl-9" placeholder="Search description or category" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <button className={`btn-secondary ${cat || method ? '!bg-brand-100 dark:!bg-brand-500/25' : ''}`} onClick={() => setShowFilters((s) => !s)} aria-label="Filters">
          <SlidersHorizontal size={18} />
        </button>
      </div>
      {showFilters && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category">
            <select className="input" value={cat} onChange={(e) => setCat(e.target.value)}>
              <option value="">All categories</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.name}{isIncome && c.kind === 'expense' ? ' (payback)' : ''}</option>)}
            </select>
          </Field>
          <Field label="Paid with">
            <select className="input" value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="">Any method</option>
              {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
            </select>
          </Field>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <section className="card lg:col-span-2">
          <div className="mb-1 flex items-baseline justify-between">
            <h2 className="font-bold">{items.length} {items.length === 1 ? 'record' : 'records'}</h2>
            <span className={`text-lg font-bold tabular ${isIncome ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>{money(total)}</span>
          </div>
          {isIncome && stats.paybacks > 0 && <p className="text-xs muted">Plus {money(stats.paybacks)} in paybacks (counted against spending).</p>}
          {items.length === 0 ? (
            <Empty icon={isIncome ? Wallet : ShoppingBag} title={filtersOn ? 'Nothing matches these filters' : `No ${isIncome ? 'income' : 'expenses'} ${period === 'month' ? `in ${monthLabel(month)}` : 'yet'}`} />
          ) : <TransactionList items={items} onSelect={setEditing} />}
        </section>

        <div className="space-y-5">
          <section className="card">
            <h2 className="mb-3 font-bold">{isIncome ? 'By source' : 'By category'}</h2>
            {breakdown.length === 0 ? <p className="text-sm muted">No data.</p> : (
              <ul className="space-y-2 text-sm">
                {breakdown.map(([id, v]) => (
                  <li key={id} className="flex items-center gap-2">
                    <Dot color={data.catMap[id]?.color} /><span className="flex-1">{data.catMap[id]?.name || 'Uncategorised'}</span>
                    <span className="tabular muted">{total > 0 ? Math.round((v / total) * 100) : 0}%</span>
                    <span className="w-24 text-right font-semibold tabular">{money(v)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {isIncome && (
            <section className="card">
              <h2 className="mb-3 font-bold">Last 6 months</h2>
              <div className="flex h-32 items-end gap-2">
                {history.map((h) => (
                  <div key={h.m} className="flex flex-1 flex-col items-center gap-1" title={`${monthLabel(h.m)}: ${money(h.v)}`}>
                    <span className="text-[10px] tabular muted">{h.v >= 1000 ? `${(h.v / 1000).toFixed(1)}k` : Math.round(h.v)}</span>
                    <div className={`w-full rounded-md ${h.m === month ? 'bg-brand-600 dark:bg-brand-400' : 'bg-brand-200 dark:bg-brand-500/40'}`} style={{ height: `${Math.max(3, (h.v / maxHist) * 88)}px` }} />
                    <span className="text-[10px] muted">{monthLabel(h.m, true).split(' ')[0]}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <RecurringPanel type={type} />
        </div>
      </div>

      <TransactionForm open={adding} onClose={() => setAdding(false)} defaultType={type} />
      <TransactionForm open={Boolean(editing)} initial={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

