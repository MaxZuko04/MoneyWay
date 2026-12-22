import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowDownRight, ArrowUpRight, CalendarClock, FileUp, Landmark, PiggyBank, ChevronRight } from 'lucide-react';
import { useData } from '../store/DataProvider';
import { useAuth } from '../store/AuthProvider';
import { Stat, ProgressBar, Dot, Empty } from '../components/ui';
import TransactionList from '../components/TransactionList';
import TransactionForm from '../components/TransactionForm';
import { balanceAt, budgetRows, budgetStatus, carryOvers, goalProgress, inMonth, summarize, upcomingBills } from '../lib/calc';
import { currentMonth, dateLabel, money, monthLabel, round2 } from '../lib/format';

export default function Dashboard() {
  const { data } = useData();
  const { user } = useAuth();
  const [editing, setEditing] = useState(null);
  const month = currentMonth();

  const v = useMemo(() => {
    const stats = summarize(inMonth(data.transactions, month), data.catMap);
    const rows = budgetRows(month, data.budgets, data.categories, stats, carryOvers(month, data)).filter((r) => r.limit > 0 || r.spent > 0);
    const totalBudget = round2(rows.reduce((s, r) => s + r.limit, 0));
    const bills = upcomingBills(data.bills, 30);
    const goalsSaved = round2(data.goals.reduce((s, g) => s + goalProgress(g).saved, 0));
    const alerts = [
      ...rows.filter((r) => budgetStatus(r) === 'over' && r.limit > 0).map((r) => ({ tone: 'red', text: `${r.category.name} is over budget by ${money(-r.left)}` })),
      ...rows.filter((r) => budgetStatus(r) === 'over' && r.limit <= 0).map((r) => ({ tone: 'amber', text: `${r.category.name}: ${money(r.spent)} spent with no budget set` })),
      ...rows.filter((r) => budgetStatus(r) === 'warn').map((r) => ({ tone: 'amber', text: `${r.category.name} has used ${Math.round(r.used)}% of its budget${r.carried > 0 ? ` (includes ${money(r.carried)} rolled over)` : ''}` })),
      ...bills.filter((b) => b.daysLeft < 0).map((b) => ({ tone: 'red', text: `${b.bill.name} (${money(b.bill.amount)}) is ${-b.daysLeft} day${b.daysLeft < -1 ? 's' : ''} overdue (due ${dateLabel(b.date)})` })),
      ...bills.filter((b) => b.daysLeft >= 0 && b.daysLeft <= 3).map((b) => ({ tone: 'amber', text: `${b.bill.name} (${money(b.bill.amount)}) is due ${b.daysLeft === 0 ? 'today' : `in ${b.daysLeft} day${b.daysLeft > 1 ? 's' : ''}`}` })),
    ];
    return { stats, rows, totalBudget, bills, goalsSaved, alerts, balance: balanceAt(data.transactions, data.settings) };
  }, [data, month]);

  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const name = user?.name?.split(' ')[0];

  if (data.transactions.length === 0) {
    return (
      <div>
        <h1 className="page-title">{hello}{name ? `, ${name}` : ''}</h1>
        <div className="card mt-5">
          <Empty icon={FileUp} title="Start with your past months"
            action={<div className="flex flex-wrap justify-center gap-2"><Link to="/settings#import" className="btn-primary">Import Excel budgets</Link></div>}>
            Import your monthly budget workbooks (Budget October 2026.xlsx and so on) to bring in every transaction, your opening balance and your budgets. Or tap + to add your first expense.
          </Empty>
        </div>
      </div>
    );
  }

  const leftInBudget = round2(v.totalBudget - v.stats.netSpent);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="page-title">{hello}{name ? `, ${name}` : ''}</h1>
        <p className="text-sm muted">{monthLabel(month)} at a glance</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Balance" icon={Landmark} value={v.balance} tone={v.balance < 0 ? 'neg' : undefined}
          sub={v.goalsSaved > 0 ? `${money(v.goalsSaved)} set aside for goals` : 'Cash you have now'} />
        <Stat label="Income" icon={ArrowDownRight} value={v.stats.income} tone="pos" sub="This month" />
        <Stat label="Spent" icon={ArrowUpRight} value={v.stats.netSpent}
          sub={v.stats.paybacks > 0 ? `After ${money(v.stats.paybacks)} paid back` : 'This month'} />
        <Stat label="Left in budget" icon={PiggyBank} value={v.totalBudget > 0 ? leftInBudget : '—'} tone={leftInBudget < 0 ? 'neg' : 'pos'}
          sub={v.totalBudget > 0 ? `of ${money(v.totalBudget)} budget` : <Link className="underline" to="/budget">Set a budget</Link>} />
      </div>

      {v.alerts.length > 0 && (
        <div className="space-y-2">
          {v.alerts.slice(0, 5).map((a) => (
            <div key={a.text} className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium ${a.tone === 'red' ? 'bg-red-50 text-red-800 dark:bg-red-500/15 dark:text-red-200' : 'bg-amber-50 text-amber-900 dark:bg-amber-500/15 dark:text-amber-100'}`}>
              <AlertTriangle size={16} className="shrink-0" />{a.text}
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-5">
        <section className="card lg:col-span-3">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-bold">Recent transactions</h2>
            <Link to="/expenses" className="flex items-center text-sm font-semibold text-brand-600 dark:text-brand-300">All <ChevronRight size={16} /></Link>
          </div>
          <TransactionList items={data.transactions} limit={8} onSelect={setEditing} />
        </section>

        <div className="space-y-5 lg:col-span-2">
          <section className="card">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-bold">Budget</h2>
              <Link to="/budget" className="flex items-center text-sm font-semibold text-brand-600 dark:text-brand-300">Details <ChevronRight size={16} /></Link>
            </div>
            {v.rows.length === 0 ? <p className="text-sm muted">No budget for this month yet. <Link to="/budget" className="underline">Set one</Link>.</p> : (
              <div className="space-y-3">
                {[...v.rows].sort((a, b) => b.used - a.used).slice(0, 6).map((r) => (
                  <div key={r.category.id}>
                    <div className="mb-1 flex justify-between text-sm">
                      <span className="flex items-center gap-2 font-medium"><Dot color={r.category.color} />{r.category.name}</span>
                      <span className="tabular muted">{money(r.spent, { decimals: 0 })} / {money(r.limit, { decimals: 0 })}</span>
                    </div>
                    <ProgressBar value={r.used} color={r.category.color} status={budgetStatus(r)} />
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-bold">Upcoming bills</h2>
              <Link to="/bills" className="flex items-center text-sm font-semibold text-brand-600 dark:text-brand-300">Bills <ChevronRight size={16} /></Link>
            </div>
            {v.bills.length === 0 ? <p className="text-sm muted">{data.bills.length ? 'Nothing due in the next 30 days.' : 'Add rent, phone and subscriptions under Bills to get reminders.'}</p> : (
              <ul className="divide-y divide-slate-100 dark:divide-white/5">
                {v.bills.slice(0, 5).map((b) => (
                  <li key={b.bill.id + b.period} className="flex items-center gap-3 py-2 text-sm">
                    <CalendarClock size={16} className={b.daysLeft < 0 ? 'text-red-600' : 'muted'} />
                    <span className="flex-1 font-medium">{b.bill.name}</span>
                    <span className={`text-xs ${b.daysLeft < 0 ? 'font-semibold text-red-600' : 'muted'}`}>{b.daysLeft < 0 ? 'Overdue' : dateLabel(b.date)}</span>
                    <span className="w-24 text-right font-semibold tabular">{money(b.bill.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {data.goals.length > 0 && (
            <section className="card">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-bold">Savings goals</h2>
                <Link to="/goals" className="flex items-center text-sm font-semibold text-brand-600 dark:text-brand-300">Goals <ChevronRight size={16} /></Link>
              </div>
              <div className="space-y-3">
                {data.goals.slice(0, 3).map((g) => {
                  const p = goalProgress(g);
                  return (
                    <div key={g.id}>
                      <div className="mb-1 flex justify-between text-sm"><span className="font-medium">{g.name}</span><span className="tabular muted">{Math.round(p.pct)}%</span></div>
                      <ProgressBar value={p.pct} color={g.color} />
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>

      <TransactionForm open={Boolean(editing)} initial={editing} onClose={() => setEditing(null)} />
    </div>
  );
}
