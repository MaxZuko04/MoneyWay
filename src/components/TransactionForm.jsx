import { useEffect, useMemo, useState } from 'react';
import { Camera, Trash2, Repeat } from 'lucide-react';
import { Modal, Field, Segmented, Dot } from './ui';
import { useData } from '../store/DataProvider';
import { PAYMENT_METHODS } from '../lib/defaults';
import { today, monthOf } from '../lib/format';

/** Shrinks a photo to fit inside 900px and stores it as a JPEG data URL (about 60–150 KB). */
async function compressImage(file) {
  const img = await new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i); i.onerror = rej;
    i.src = URL.createObjectURL(file);
  });
  const scale = Math.min(1, 900 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(img.src);
  return c.toDataURL('image/jpeg', 0.6);
}

export default function TransactionForm({ open, onClose, initial, defaultType = 'expense' }) {
  const { data, saveTransaction, deleteTransaction, saveRecurring, notify } = useData();
  const editing = Boolean(initial?.id);
  const blank = () => ({ type: defaultType, amount: '', date: today(), categoryId: '', description: '', method: '', receipt: null });
  const [t, setT] = useState(blank);
  const [repeat, setRepeat] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) { setT(initial ? { ...blank(), ...initial, amount: String(initial.amount ?? '') } : blank()); setRepeat(false); setError(''); }
  }, [open, initial]); // eslint-disable-line react-hooks/exhaustive-deps

  const cats = useMemo(() => {
    if (!data) return [];
    const active = data.categories.filter((c) => !c.archived || c.id === t.categoryId);
    if (t.type === 'expense') return active.filter((c) => c.kind === 'expense');
    // Income can go to an income source, or to a spending category as a payback.
    return [...active.filter((c) => c.kind === 'income'), ...active.filter((c) => c.kind === 'expense')];
  }, [data, t.type, t.categoryId]);

  if (!data) return null;
  const set = (k) => (e) => setT((s) => ({ ...s, [k]: e?.target ? e.target.value : e }));
  const isPayback = t.type === 'income' && data.catMap[t.categoryId]?.kind === 'expense';

  const submit = (e) => {
    e.preventDefault();
    const amount = Number(String(t.amount).replace(/,/g, ''));
    if (!(amount > 0)) return setError('Enter an amount above 0.');
    if (!t.categoryId) return setError('Pick a category.');
    if (!t.date) return setError('Pick a date.');
    const rec = saveTransaction({ ...t, amount, description: t.description.trim() });
    if (repeat && !editing) {
      saveRecurring({
        type: t.type, amount, day: Number(t.date.slice(8, 10)), categoryId: t.categoryId,
        description: t.description.trim() || data.catMap[t.categoryId]?.name, method: t.method, startMonth: monthOf(t.date), lastMonth: monthOf(t.date),
      });
    }
    notify(editing ? 'Saved' : `${t.type === 'income' ? 'Income' : 'Expense'} added`);
    onClose(rec);
  };

  const onPhoto = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try { setT((s) => ({ ...s, receipt: null })); const url = await compressImage(f); setT((s) => ({ ...s, receipt: url })); } catch { setError('Could not read that photo.'); }
  };

  return (
    <Modal open={open} onClose={() => onClose()} title={editing ? 'Edit transaction' : t.type === 'income' ? 'Add income' : 'Add expense'}
      footer={<>
        {editing && (
          <button type="button" className="btn-danger" onClick={() => { deleteTransaction(initial.id); notify('Deleted'); onClose(); }}>
            <Trash2 size={16} /> Delete
          </button>
        )}
        <button type="button" className="btn-secondary ml-auto" onClick={() => onClose()}>Cancel</button>
        <button type="submit" form="txn-form" className="btn-primary">Save</button>
      </>}>
      <form id="txn-form" onSubmit={submit} className="space-y-4">
        {!initial?.billId && !initial?.recurringId && (
          <Segmented value={t.type} onChange={(v) => setT((s) => ({ ...s, type: v, categoryId: '' }))}
            options={[{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }]} />
        )}
        <div>
          <span className="label">Amount ({data.settings.currency})</span>
          <input className="input !py-3 text-2xl font-bold tabular" inputMode="decimal" autoFocus={!editing} placeholder="0.00"
            value={t.amount} onChange={(e) => set('amount')(e.target.value.replace(/[^\d.,]/g, ''))} />
        </div>
        <div>
          <span className="label">{t.type === 'income' ? 'Source / category' : 'Category'}</span>
          <div className="flex flex-wrap gap-1.5">
            {cats.map((c, i) => (
              <span key={c.id} className="contents">
                {t.type === 'income' && i > 0 && c.kind === 'expense' && cats[i - 1].kind === 'income' && (
                  <span className="w-full pt-1 text-xs muted">Payback (someone paid you back for):</span>
                )}
                <button type="button" onClick={() => set('categoryId')(c.id)}
                  className={`chip border transition ${t.categoryId === c.id ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/20 dark:text-brand-200' : 'border-slate-200 dark:border-white/10'}`}>
                  <Dot color={c.color} size={8} />{c.name}
                </button>
              </span>
            ))}
          </div>
          {isPayback && <p className="mt-1.5 text-xs text-amber-700 dark:text-amber-300">Counts as a payback: it lowers {data.catMap[t.categoryId].name} spending instead of adding income.</p>}
        </div>
        <Field label="Description">
          <input className="input" placeholder={t.type === 'income' ? 'e.g. Monthly allowance' : 'e.g. Nasi lemak'} value={t.description} onChange={set('description')} maxLength={120} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date"><input type="date" className="input" value={t.date} onChange={set('date')} /></Field>
          <Field label="Paid with">
            <select className="input" value={t.method} onChange={set('method')}>
              <option value="">—</option>
              {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
            </select>
          </Field>
        </div>
        {t.type === 'expense' && (
          <div>
            <span className="label">Receipt (optional)</span>
            {t.receipt ? (
              <div className="flex items-center gap-3">
                <img src={t.receipt} alt="Receipt" className="h-20 w-20 rounded-xl object-cover ring-1 ring-slate-900/10" />
                <button type="button" className="btn-ghost text-sm" onClick={() => set('receipt')(null)}>Remove</button>
              </div>
            ) : (
              <label className="btn-secondary cursor-pointer">
                <Camera size={16} /> Add photo
                <input type="file" accept="image/*" capture="environment" className="hidden" onChange={onPhoto} />
              </label>
            )}
          </div>
        )}
        {!editing && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} />
            <Repeat size={14} /> Repeat every month on this day
          </label>
        )}
        {initial?.recurringId && <p className="text-xs muted">Added automatically by a monthly repeat.</p>}
        {initial?.billId && <p className="text-xs muted">Created when a bill was marked as paid.</p>}
        {error && <p className="text-sm font-medium text-red-600">{error}</p>}
      </form>
    </Modal>
  );
}
