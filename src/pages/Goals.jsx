import { useState } from 'react';
import { Plus, Target, Trash2, Pencil, Trophy } from 'lucide-react';
import { useData } from '../store/DataProvider';
import { PageHeader, ProgressBar, Empty, Modal, Field } from '../components/ui';
import { goalProgress } from '../lib/calc';
import { dateLabel, money, round2, today, uid } from '../lib/format';
import { PALETTE } from '../lib/defaults';

function GoalForm({ goal, onClose }) {
  const { saveGoal, deleteGoal, notify } = useData();
  const [g, setG] = useState(() => ({ name: '', target: '', targetDate: '', color: PALETTE[0], ...goal, target: goal?.target != null ? String(goal.target) : '' }));
  const [err, setErr] = useState('');
  const submit = (e) => {
    e.preventDefault();
    if (!g.name.trim()) return setErr('Give the goal a name.');
    if (!(Number(g.target) > 0)) return setErr('Enter a target above 0.');
    saveGoal({ ...g, name: g.name.trim(), target: round2(g.target) });
    notify('Goal saved'); onClose();
  };
  return (
    <Modal open onClose={onClose} title={goal?.id ? 'Edit goal' : 'New savings goal'}
      footer={<>
        {goal?.id && <button className="btn-danger" onClick={() => { if (confirm(`Delete “${goal.name}” and its saving history?`)) { deleteGoal(goal.id); onClose(); } }}><Trash2 size={16} /> Delete</button>}
        <button className="btn-secondary ml-auto" onClick={onClose}>Cancel</button>
        <button className="btn-primary" type="submit" form="goal-form">Save</button>
      </>}>
      <form id="goal-form" onSubmit={submit} className="space-y-3">
        <Field label="Goal"><input className="input" placeholder="e.g. Emergency fund, New laptop" value={g.name} onChange={(e) => setG({ ...g, name: e.target.value })} autoFocus /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Target amount"><input className="input" inputMode="decimal" value={g.target} onChange={(e) => setG({ ...g, target: e.target.value.replace(/[^\d.]/g, '') })} /></Field>
          <Field label="Target date"><input type="date" className="input" value={g.targetDate || ''} min={today()} onChange={(e) => setG({ ...g, targetDate: e.target.value })} /></Field>
        </div>
        <div>
          <span className="label">Colour</span>
          <div className="flex flex-wrap gap-2">
            {PALETTE.map((c) => (
              <button type="button" key={c} onClick={() => setG({ ...g, color: c })} aria-label={c}
                className={`h-8 w-8 rounded-full ring-offset-2 dark:ring-offset-[#17201d] ${g.color === c ? 'ring-2 ring-slate-500' : ''}`} style={{ background: c }} />
            ))}
          </div>
        </div>
        {err && <p className="text-sm text-red-600">{err}</p>}
      </form>
    </Modal>
  );
}

function Contribute({ goal, onClose }) {
  const { saveGoal, notify } = useData();
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today());
  const [withdraw, setWithdraw] = useState(false);
  const p = goalProgress(goal);
  const submit = (e) => {
    e.preventDefault();
    const v = round2(amount);
    if (!(v > 0)) return;
    saveGoal({ ...goal, contributions: [...(goal.contributions || []), { id: uid(), date, amount: withdraw ? -v : v }] });
    notify(withdraw ? 'Withdrawal recorded' : `${money(v)} added to ${goal.name}`); onClose();
  };
  const remove = (id) => saveGoal({ ...goal, contributions: goal.contributions.filter((c) => c.id !== id) });
  return (
    <Modal open onClose={onClose} title={goal.name}
      footer={<><button className="btn-secondary ml-auto" onClick={onClose}>Close</button><button className="btn-primary" type="submit" form="contrib-form">{withdraw ? 'Withdraw' : 'Add saving'}</button></>}>
      <form id="contrib-form" onSubmit={submit} className="space-y-3">
        <div className="flex gap-2">
          <button type="button" className={`chip border ${!withdraw ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/20' : 'border-slate-200 dark:border-white/10'}`} onClick={() => setWithdraw(false)}>Add saving</button>
          <button type="button" className={`chip border ${withdraw ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/20' : 'border-slate-200 dark:border-white/10'}`} onClick={() => setWithdraw(true)}>Take out</button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount"><input className="input text-lg font-bold" inputMode="decimal" autoFocus value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} placeholder={p.perMonth ? String(p.perMonth) : '0.00'} /></Field>
          <Field label="Date"><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        </div>
      </form>
      {goal.contributions?.length > 0 && (
        <div className="mt-5">
          <div className="label">History</div>
          <ul className="divide-y divide-slate-100 text-sm dark:divide-white/5">
            {[...goal.contributions].sort((a, b) => b.date.localeCompare(a.date)).map((c) => (
              <li key={c.id} className="flex items-center gap-2 py-1.5">
                <span className="flex-1 muted">{dateLabel(c.date, { year: true })}</span>
                <span className={`font-semibold tabular ${c.amount < 0 ? 'text-red-600' : ''}`}>{money(c.amount, { sign: true })}</span>
                <button className="btn-ghost !p-1" onClick={() => remove(c.id)} aria-label="Remove"><Trash2 size={14} /></button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}

export default function Goals() {
  const { data } = useData();
  const [form, setForm] = useState(null);
  const [contrib, setContrib] = useState(null);
  const totalSaved = round2(data.goals.reduce((s, g) => s + goalProgress(g).saved, 0));
  const totalPerMonth = round2(data.goals.reduce((s, g) => s + (goalProgress(g).perMonth || 0), 0));

  return (
    <div className="space-y-5">
      <PageHeader title="Savings goals" subtitle="Save towards something specific, not just what is left over">
        <button className="btn-primary" onClick={() => setForm({})}><Plus size={18} /> New goal</button>
      </PageHeader>

      {data.goals.length === 0 ? (
        <div className="card">
          <Empty icon={Target} title="No goals yet" action={<button className="btn-primary" onClick={() => setForm({})}><Plus size={18} /> Create a goal</button>}>
            For example an emergency fund of 3 months of spending, a new laptop, or a trip. The app works out how much to save each month.
          </Empty>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div className="card !p-4"><div className="label">Saved in total</div><div className="text-xl font-bold tabular">{money(totalSaved)}</div></div>
            <div className="card !p-4"><div className="label">Needed per month</div><div className="text-xl font-bold tabular">{money(totalPerMonth)}</div><div className="text-xs muted">to hit every target date</div></div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {data.goals.map((g) => {
              const p = goalProgress(g);
              return (
                <div key={g.id} className="card">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="flex items-center gap-2 font-bold">{p.done && <Trophy size={16} className="text-amber-500" />}{g.name}</h3>
                      <p className="text-xs muted">{g.targetDate ? `By ${dateLabel(g.targetDate, { year: true })}` : 'No target date'}</p>
                    </div>
                    <button className="btn-ghost !p-1.5" onClick={() => setForm(g)} aria-label="Edit goal"><Pencil size={16} /></button>
                  </div>
                  <div className="my-3 flex items-baseline gap-1">
                    <span className="text-2xl font-bold tabular">{money(p.saved)}</span>
                    <span className="text-sm muted">/ {money(g.target)}</span>
                  </div>
                  <ProgressBar value={p.pct} color={g.color} />
                  <div className="mt-2 flex justify-between text-xs">
                    <span className="muted">{Math.round(p.pct)}% · {p.done ? 'Reached!' : `${money(p.left)} to go`}</span>
                    {p.perMonth != null && <span className="font-semibold">{money(p.perMonth)}/month for {p.monthsLeft} mo</span>}
                  </div>
                  <button className="btn-secondary mt-4 w-full" onClick={() => setContrib(g)}><Plus size={16} /> Add saving</button>
                </div>
              );
            })}
          </div>
          <p className="text-xs muted">Savings here are set aside from your balance. They are tracked separately and are not counted as spending.</p>
        </>
      )}
      {form && <GoalForm goal={form} onClose={() => setForm(null)} />}
      {contrib && <Contribute goal={data.goals.find((g) => g.id === contrib.id) || contrib} onClose={() => setContrib(null)} />}
    </div>
  );
}
