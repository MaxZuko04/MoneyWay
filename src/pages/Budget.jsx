import { useEffect, useMemo, useState } from 'react';
import { Copy, Pencil, PiggyBank, Info } from 'lucide-react';
import { useData } from '../store/DataProvider';
import { PageHeader, MonthPicker, ProgressBar, Dot, Empty } from '../components/ui';
import { budgetRows, budgetStatus, carryOvers, inMonth, summarize } from '../lib/calc';
import { addMonths, currentMonth, daysInMonth, monthLabel, money, round2, today } from '../lib/format';
import { GROUP_LABELS, GROUP_SHARE } from '../lib/defaults';

export default function Budget() {
  const { data, saveBudget, notify } = useData();
  const [month, setMonth] = useState(currentMonth());
  const [edit, setEdit] = useState(null);
  const [roll, setRoll] = useState({});
  useEffect(() => setEdit(null), [month]);

  const budget = data.budgets[month];
  const stats = useMemo(() => summarize(inMonth(data.transactions, month), data.catMap), [data, month]);
  const rows = budgetRows(month, data.budgets, data.categories, stats, carryOvers(month, data));
  const shown = budget ? rows.filter((r) => r.hasLimit || r.spent > 0) : rows.filter((r) => r.spent > 0);
  const totalLimit = round2(rows.reduce((s, r) => s + r.limit, 0));
  const totalSpent = round2(rows.reduce((s, r) => s + r.spent, 0));

  const previous = useMemo(() => {
    for (let m = addMonths(month, -1), i = 0; i < 24; m = addMonths(m, -1), i += 1) if (data.budgets[m]) return m;
    return null;
  }, [data.budgets, month]);

  const startEdit = (limits = budget?.limits || {}) => {
    setRoll({ ...budget?.rollover });
    setEdit(Object.fromEntries(data.categories.filter((c) => c.kind === 'expense' && !c.archived).map((c) => [c.id, limits[c.id] != null ? String(limits[c.id]) : ''])));
  };
  const save = () => {
    const limits = {};
    Object.entries(edit).forEach(([id, v]) => { if (v !== '' && !Number.isNaN(Number(v))) limits[id] = round2(v); });
    saveBudget(month, limits, roll); setEdit(null); notify('Budget saved');
  };
  const copyPrevious = () => {
    if (budget && !confirm(`Replace the ${monthLabel(month)} budget with ${monthLabel(previous)}’s limits?`)) return;
    saveBudget(month, { ...data.budgets[previous].limits }, { ...data.budgets[previous].rollover }); notify(`Copied from ${monthLabel(previous)}`); };

  // Pace: how much of the month has passed vs how much budget is used.
  const isCurrent = month === currentMonth();
  const dayPct = isCurrent ? (Number(today().slice(8, 10)) / daysInMonth(month)) * 100 : month < currentMonth() ? 100 : 0;

  // 50/30/20 guide, based on this month's income.
  const groups = ['needs', 'wants', 'savings'].map((g) => {
    const catIds = data.categories.filter((c) => c.kind === 'expense' && c.group === g).map((c) => c.id);
    return {
      g, target: round2(stats.income * GROUP_SHARE[g]),
      budgeted: round2(rows.filter((r) => catIds.includes(r.category.id)).reduce((s, r) => s + r.limit, 0)),
      spent: round2(rows.filter((r) => catIds.includes(r.category.id)).reduce((s, r) => s + r.spent, 0)),
    };
  });

  return (
    <div className="space-y-5">
      <PageHeader title="Budget" subtitle="A spending limit for each category, every month">
        <MonthPicker month={month} onChange={setMonth} max={addMonths(currentMonth(), 12)} />
      </PageHeader>

      {!budget && !edit ? (
        <div className="card">
          <Empty icon={PiggyBank} title={`No budget for ${monthLabel(month)}`}
            action={<div className="flex flex-wrap justify-center gap-2">
              {previous && <button className="btn-primary" onClick={copyPrevious}><Copy size={16} /> Copy {monthLabel(previous)}</button>}
              <button className={previous ? 'btn-secondary' : 'btn-primary'} onClick={() => startEdit({})}><Pencil size={16} /> Set limits</button>
            </div>}>
            {previous ? 'Start from last budget and adjust, or set new limits.' : 'Set how much you plan to spend on each category this month.'}
          </Empty>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <div className="card !p-4"><div className="label">Budget</div><div className="text-lg font-bold tabular sm:text-xl">{money(totalLimit)}</div></div>
            <div className="card !p-4"><div className="label">Spent</div><div className="text-lg font-bold tabular sm:text-xl">{money(totalSpent)}</div></div>
            <div className="card !p-4"><div className="label">Left</div>
              <div className={`text-lg font-bold tabular sm:text-xl ${totalLimit - totalSpent < 0 ? 'text-red-600' : 'text-emerald-600 dark:text-emerald-400'}`}>{money(totalLimit - totalSpent)}</div>
            </div>
          </div>

          <section className="card">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-bold">Categories</h2>
              {edit ? (
                <div className="flex gap-2">
                  <button className="btn-secondary" onClick={() => setEdit(null)}>Cancel</button>
                  <button className="btn-primary" onClick={save}>Save</button>
                </div>
              ) : (
                <div className="flex gap-2">
                  {previous && <button className="btn-ghost text-sm" onClick={copyPrevious} title={`Replace with ${monthLabel(previous)}`}><Copy size={16} /><span className="hidden sm:inline">Copy {monthLabel(previous, true)}</span></button>}
                  <button className="btn-secondary" onClick={() => startEdit()}><Pencil size={16} /> Edit</button>
                </div>
              )}
            </div>

            {edit ? (
              <div className="divide-y divide-slate-100 dark:divide-white/5">
                {Object.keys(edit).map((id) => {
                  const c = data.catMap[id];
                  return (
                    <div key={id} className="flex items-center gap-3 py-2">
                      <Dot color={c.color} /><span className="flex-1 text-sm font-medium">{c.name}</span>
                      <label className="flex items-center gap-1.5 text-xs muted">
                        <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={Boolean(roll[id])}
                          onChange={(e) => setRoll({ ...roll, [id]: e.target.checked })} />
                        Roll over
                      </label>
                      <span className="text-sm muted">{data.settings.currency}</span>
                      <input aria-label={`${c.name} limit`} className="input !w-28 text-right tabular" inputMode="decimal" placeholder="—" value={edit[id]}
                        onChange={(e) => setEdit({ ...edit, [id]: e.target.value.replace(/[^\d.]/g, '') })} />
                    </div>
                  );
                })}
                <p className="py-2 text-xs muted">Roll over adds what is left at the end of this month to next month’s limit.</p>
                <div className="flex justify-between pt-3 text-sm font-semibold">
                  <span>Total</span><span className="tabular">{money(Object.values(edit).reduce((s, v) => s + (Number(v) || 0), 0))}</span>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {isCurrent && totalLimit > 0 && (
                  <p className="flex items-center gap-1.5 text-xs muted"><Info size={14} />{Math.round(dayPct)}% of the month has passed. Bars past that pace are spending fast.</p>
                )}
                {shown.map((r) => {
                  const st = budgetStatus(r);
                  return (
                    <div key={r.category.id}>
                      <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                        <span className="flex items-center gap-2 font-medium"><Dot color={r.category.color} />{r.category.name}</span>
                        <span className="tabular">
                          <span className="font-semibold">{money(r.spent)}</span>
                          <span className="muted"> / {r.hasLimit ? money(r.limit) : 'no limit'}</span>
                        </span>
                      </div>
                      <div className="relative">
                        <ProgressBar value={r.used} color={r.category.color} status={st} />
                        {isCurrent && r.limit > 0 && <span className="absolute -top-0.5 h-3 w-0.5 rounded bg-slate-400/70" style={{ left: `${dayPct}%` }} />}
                      </div>
                      <div className={`mt-1 text-xs ${st === 'over' ? 'font-semibold text-red-600 dark:text-red-400' : st === 'warn' ? 'text-amber-700 dark:text-amber-300' : 'muted'}`}>
                        {r.limit > 0 ? (r.left >= 0 ? `${money(r.left)} left` : `${money(-r.left)} over`) : r.spent > 0 ? 'Spent without a budget' : ''}
                        {r.carried > 0 && ` · includes ${money(r.carried)} rolled over`}
                        {r.limit > 0 && st !== 'ok' && ` · ${Math.round(r.used)}% used`}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      <section className="card">
        <h2 className="font-bold">50/30/20 guide</h2>
        <p className="mb-3 text-sm muted">
          {stats.income > 0
            ? `Based on ${money(stats.income)} income in ${monthLabel(month)}: half for needs, 30% for wants, 20% for savings and paying debt.`
            : 'Add this month’s income to see how your budget compares with the 50/30/20 rule.'}
        </p>
        {stats.income > 0 && (
          <div className="grid gap-3 sm:grid-cols-3">
            {groups.map((x) => (
              <div key={x.g} className="rounded-xl bg-slate-50 p-3 dark:bg-white/5">
                <div className="text-sm font-semibold">{GROUP_LABELS[x.g]}</div>
                <div className="mt-1 text-xs muted">Guide {money(x.target)}</div>
                <div className="text-xs muted">Budgeted {money(x.budgeted)}</div>
                <div className={`text-xs font-semibold ${x.g !== 'savings' && x.spent > x.target ? 'text-red-600' : ''}`}>Spent {money(x.spent)}</div>
              </div>
            ))}
          </div>
        )}
        <p className="mt-3 text-xs muted">Change which group a category belongs to in Settings → Categories.</p>
      </section>
    </div>
  );
}
