import { useMemo, useState } from 'react';
import { Plus, CalendarClock, Check, Trash2, Pencil, Undo2 } from 'lucide-react';
import { useData } from '../store/DataProvider';
import { PageHeader, Empty, Modal, Field, Dot, Segmented } from '../components/ui';
import { billDue, inMonth, monthlyBillTotal, summarize, upcomingBills } from '../lib/calc';
import { currentMonth, dateLabel, money, round2, today, daysUntil, monthLabel } from '../lib/format';
import { PAYMENT_METHODS } from '../lib/defaults';

const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleDateString('en-MY', { month: 'long' }));

function BillForm({ bill, onClose }) {
  const { data, saveBill, deleteBill, notify } = useData();
  const [b, setB] = useState(() => ({
    name: '', amount: '', frequency: 'monthly', dueDay: 1, dueMonth: Number(today().slice(5, 7)), categoryId: 'utilities', method: '', active: true,
    ...bill, amount: bill?.amount != null ? String(bill.amount) : '',
  }));
  const [err, setErr] = useState('');
  const set = (k) => (e) => setB({ ...b, [k]: e.target.value });
  const submit = (e) => {
    e.preventDefault();
    if (!b.name.trim()) return setErr('Name the bill.');
    if (!(Number(b.amount) > 0)) return setErr('Enter an amount above 0.');
    saveBill({
      ...b, name: b.name.trim(), amount: round2(b.amount), dueDay: Math.min(31, Math.max(1, Number(b.dueDay) || 1)), dueMonth: Number(b.dueMonth),
      startMonth: b.startMonth || currentMonth(),
    });
    notify('Bill saved'); onClose();
  };
  return (
    <Modal open onClose={onClose} title={bill?.id ? 'Edit bill' : 'New bill'}
      footer={<>
        {bill?.id && <button className="btn-danger" onClick={() => { if (confirm(`Delete “${bill.name}”? Past payments stay in your expenses.`)) { deleteBill(bill.id); onClose(); } }}><Trash2 size={16} /> Delete</button>}
        <button className="btn-secondary ml-auto" onClick={onClose}>Cancel</button>
        <button className="btn-primary" type="submit" form="bill-form">Save</button>
      </>}>
      <form id="bill-form" onSubmit={submit} className="space-y-3">
        <Field label="Name"><input className="input" placeholder="e.g. Rent, Phone plan, Spotify" value={b.name} onChange={set('name')} autoFocus /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount"><input className="input" inputMode="decimal" value={b.amount} onChange={(e) => setB({ ...b, amount: e.target.value.replace(/[^\d.]/g, '') })} /></Field>
          <Field label="Repeats">
            <Segmented value={b.frequency} onChange={(v) => setB({ ...b, frequency: v })} options={[{ value: 'monthly', label: 'Monthly' }, { value: 'yearly', label: 'Yearly' }]} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Due day"><input className="input" type="number" min="1" max="31" value={b.dueDay} onChange={set('dueDay')} /></Field>
          {b.frequency === 'yearly' && (
            <Field label="Due month">
              <select className="input" value={b.dueMonth} onChange={set('dueMonth')}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>
            </Field>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category">
            <select className="input" value={b.categoryId} onChange={set('categoryId')}>
              {data.categories.filter((c) => c.kind === 'expense' && !c.archived).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Paid with">
            <select className="input" value={b.method} onChange={set('method')}><option value="">—</option>{PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}</select>
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={b.active !== false} onChange={(e) => setB({ ...b, active: e.target.checked })} />
          Active (untick if you cancelled it)
        </label>
        {err && <p className="text-sm text-red-600">{err}</p>}
      </form>
    </Modal>
  );
}

function PayDialog({ due, onClose }) {
  const { markBillPaid, notify } = useData();
  const [amount, setAmount] = useState(String(due.bill.amount));
  const [date, setDate] = useState(today());
  return (
    <Modal open onClose={onClose} title={`Pay ${due.bill.name}`}
      footer={<><button className="btn-secondary ml-auto" onClick={onClose}>Cancel</button>
        <button className="btn-primary" onClick={() => { markBillPaid(due.bill, due.period, date, Number(amount) || due.bill.amount); notify(`${due.bill.name} marked as paid`); onClose(); }}><Check size={16} /> Mark as paid</button></>}>
      <p className="mb-3 text-sm muted">This adds the payment to your expenses.</p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Amount paid"><input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} /></Field>
        <Field label="Date paid"><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

export default function Bills() {
  const { data, unmarkBillPaid } = useData();
  const [form, setForm] = useState(null);
  const [paying, setPaying] = useState(null);
  const month = currentMonth();

  const fixed = monthlyBillTotal(data.bills);
  const upcoming = useMemo(() => upcomingBills(data.bills, 30), [data.bills]);
  const monthTx = inMonth(data.transactions, month);
  const stats = summarize(monthTx, data.catMap);
  const billPaid = monthTx.filter((t) => t.billId && t.type === 'expense').reduce((s, t) => s + t.amount, 0);

  return (
    <div className="space-y-5">
      <PageHeader title="Bills & recurring payments" subtitle="Rent, phone, internet, subscriptions and loan repayments">
        <button className="btn-primary" onClick={() => setForm({})}><Plus size={18} /> New bill</button>
      </PageHeader>

      {data.bills.length === 0 ? (
        <div className="card">
          <Empty icon={CalendarClock} title="No bills yet" action={<button className="btn-primary" onClick={() => setForm({})}><Plus size={18} /> Add a bill</button>}>
            Add fixed payments like rent (RM 250), your phone plan or Spotify. You get reminders before they are due, and one tap records the payment.
          </Empty>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div className="card !p-4"><div className="label">Fixed each month</div><div className="text-xl font-bold tabular">{money(fixed)}</div><div className="text-xs muted">yearly bills spread over 12 months</div></div>
            <div className="card !p-4"><div className="label">Flexible spending</div><div className="text-xl font-bold tabular">{money(stats.netSpent - billPaid)}</div><div className="text-xs muted">{monthLabel(month)}, bills excluded</div></div>
          </div>

          <section className="card">
            <h2 className="mb-2 font-bold">Due in the next 30 days</h2>
            {upcoming.length === 0 ? <p className="text-sm muted">All paid. Nothing due in the next 30 days.</p> : (
              <ul className="divide-y divide-slate-100 dark:divide-white/5">
                {upcoming.map((u) => {
                  const overdue = u.daysLeft < 0;
                  return (
                    <li key={u.bill.id + u.period} className="flex items-center gap-3 py-2.5">
                      <div className={`w-14 shrink-0 rounded-xl py-1 text-center ${overdue ? 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300' : 'bg-slate-50 dark:bg-white/5'}`}>
                        <div className="text-[10px] font-semibold uppercase">{dateLabel(u.date).split(' ')[1]}</div>
                        <div className="text-lg font-bold leading-tight">{Number(u.date.slice(8, 10))}</div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">{u.bill.name}</div>
                        <div className={`text-xs ${overdue ? 'font-semibold text-red-600' : 'muted'}`}>
                          {overdue ? `Overdue by ${-u.daysLeft} day${u.daysLeft < -1 ? 's' : ''}` : u.daysLeft === 0 ? 'Due today' : `In ${u.daysLeft} day${u.daysLeft > 1 ? 's' : ''}`}
                        </div>
                      </div>
                      <span className="font-semibold tabular">{money(u.bill.amount)}</span>
                      <button className="btn-primary !px-3 !py-2" onClick={() => setPaying(u)}><Check size={16} /><span className="hidden sm:inline">Paid</span></button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="card">
            <h2 className="mb-2 font-bold">All bills</h2>
            <ul className="divide-y divide-slate-100 dark:divide-white/5">
              {data.bills.map((b) => {
                const due = billDue(b, month);
                const paidId = due && b.paid?.[due.period];
                return (
                  <li key={b.id} className={`flex items-center gap-3 py-2.5 ${b.active === false ? 'opacity-50' : ''}`}>
                    <Dot color={data.catMap[b.categoryId]?.color} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{b.name}</div>
                      <div className="text-xs muted">
                        {b.frequency === 'yearly' ? `Yearly, ${b.dueDay} ${MONTHS[(b.dueMonth || 1) - 1]}` : `Monthly, day ${b.dueDay}`}
                        {b.active === false ? ' · inactive' : paidId ? ' · paid this month' : due && daysUntil(due.date) < 0 ? ' · unpaid' : ''}
                      </div>
                    </div>
                    <span className="font-semibold tabular">{money(b.amount)}</span>
                    {paidId && <button className="btn-ghost !p-1.5" title="Undo payment" onClick={() => unmarkBillPaid(b, due.period)}><Undo2 size={16} /></button>}
                    <button className="btn-ghost !p-1.5" onClick={() => setForm(b)} aria-label={`Edit ${b.name}`}><Pencil size={16} /></button>
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}
      {form && <BillForm bill={form} onClose={() => setForm(null)} />}
      {paying && <PayDialog due={paying} onClose={() => setPaying(null)} />}
    </div>
  );
}
