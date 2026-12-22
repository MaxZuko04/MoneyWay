import { useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import {
  ResponsiveContainer, PieChart, Pie, Cell, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid, LineChart, Line, Legend,
} from 'recharts';
import { useData } from '../store/DataProvider';
import { PageHeader, MonthPicker, Segmented, Dot, Empty } from '../components/ui';
import { balanceAt, budgetRows, carryOvers, dailySeries, inMonth, summarize } from '../lib/calc';
import { addMonths, currentMonth, dateLabel, daysInMonth, monthLabel, money, round2 } from '../lib/format';
import { OTHER_COLOR } from '../lib/defaults';

const INCOME_COLOR = '#257de0';
const SPEND_COLOR = '#f47230';
const axis = { tick: { fill: 'currentColor', fontSize: 11 }, axisLine: false, tickLine: false };
const short = (v) => (Math.abs(v) >= 1000 ? `${round2(v / 1000)}k` : String(Math.round(v)));

function ChartTip({ active, payload, label, labelFormat }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl bg-white px-3 py-2 text-xs shadow-lg ring-1 ring-slate-900/10 dark:bg-[#1f2a26] dark:ring-white/10">
      {label != null && <div className="mb-1 font-semibold">{labelFormat ? labelFormat(label) : label}</div>}
      {payload.map((p) => (
        <div key={p.dataKey + p.name} className="flex items-center gap-2">
          <Dot color={p.color || p.payload?.color} size={8} /><span className="muted">{p.name}</span>
          <span className="ml-auto pl-3 font-semibold tabular">{money(p.value)}</span>
        </div>
      ))}
    </div>
  );
}

function MonthReport({ month }) {
  const { data } = useData();
  const tx = inMonth(data.transactions, month);
  const s = summarize(tx, data.catMap);
  const rows = budgetRows(month, data.budgets, data.categories, s, carryOvers(month, data)).filter((r) => r.spent !== 0 || r.limit > 0).sort((a, b) => b.spent - a.spent);
  const totalBudget = rows.reduce((x, r) => x + r.limit, 0);

  // Donut: top 7 categories, the rest folded into "Other".
  const positive = rows.filter((r) => r.spent > 0);
  const slices = positive.slice(0, 7).map((r) => ({ name: r.category.name, value: r.spent, color: r.category.color }));
  const rest = positive.slice(7).reduce((x, r) => x + r.spent, 0);
  if (rest > 0) slices.push({ name: 'Other', value: round2(rest), color: OTHER_COLOR });

  const daily = dailySeries(data.transactions, month, data.catMap);
  const n = daysInMonth(month);
  const pace = daily.map((d) => ({ ...d, budget: totalBudget > 0 ? round2((totalBudget / n) * d.day) : undefined }));
  const lastDay = month === currentMonth() ? Number(new Date().getDate()) : n;
  const paceShown = pace.map((d) => (d.day > lastDay ? { ...d, cumulative: undefined } : d));

  const trend = Array.from({ length: 12 }, (_, i) => addMonths(month, i - 11)).map((m) => {
    const x = summarize(inMonth(data.transactions, m), data.catMap);
    return { m, label: monthLabel(m, true), Income: round2(x.income), Spending: x.netSpent };
  });
  const biggest = tx.filter((t) => t.type === 'expense').sort((a, b) => b.amount - a.amount).slice(0, 5);
  const opening = balanceAt(data.transactions, data.settings, `${addMonths(month, -1)}-31`);
  const closing = balanceAt(data.transactions, data.settings, `${month}-31`);

  if (tx.length === 0) return <div className="card"><Empty title={`No transactions in ${monthLabel(month)}`} /></div>;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Income', s.income], ['Spent', s.netSpent],
          ['Saved', s.net, s.income > 0 ? `${Math.round((s.net / s.income) * 100)}% of income` : ''],
          ['Balance', closing, `${money(closing - opening, { sign: true })} this month`],
        ].map(([l, v, sub]) => (
          <div key={l} className="card !p-4">
            <div className="label">{l}</div>
            <div className={`text-xl font-bold tabular ${l === 'Saved' && v < 0 ? 'text-red-600' : ''}`}>{money(v)}</div>
            {sub && <div className="text-xs muted">{sub}</div>}
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card">
          <h2 className="font-bold">Spending by category</h2>
          <p className="mb-2 text-xs muted">After paybacks</p>
          <div className="h-56">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={slices} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="90%" paddingAngle={1} stroke="var(--pie-gap, #fff)" strokeWidth={2} isAnimationActive={false}>
                  {slices.map((x) => <Cell key={x.name} fill={x.color} />)}
                </Pie>
                <Tooltip content={<ChartTip />} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card overflow-x-auto">
          <h2 className="mb-2 font-bold">Category summary</h2>
          <table className="w-full whitespace-nowrap text-sm [&_td:not(:first-child)]:pl-3 [&_th:not(:first-child)]:pl-3">
            <thead><tr className="text-left text-xs muted"><th className="py-1 font-semibold">Category</th><th className="text-right font-semibold">Spent</th><th className="text-right font-semibold">Budget</th><th className="text-right font-semibold">Share</th></tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {rows.map((r) => (
                <tr key={r.category.id}>
                  <td className="py-1.5"><span className="flex items-center gap-2"><Dot color={r.category.color} />{r.category.name}</span></td>
                  <td className={`text-right tabular ${r.limit > 0 && r.spent > r.limit ? 'font-semibold text-red-600' : ''}`}>{money(r.spent)}</td>
                  <td className="text-right tabular muted">{r.limit > 0 ? money(r.limit) : '—'}</td>
                  <td className="text-right tabular muted">{s.netSpent > 0 ? `${Math.round((r.spent / s.netSpent) * 100)}%` : '—'}</td>
                </tr>
              ))}
              <tr className="font-semibold"><td className="py-1.5">Total</td><td className="text-right tabular">{money(s.netSpent)}</td><td className="text-right tabular">{totalBudget ? money(totalBudget) : '—'}</td><td /></tr>
            </tbody>
          </table>
        </section>
      </div>

      <section className="card">
        <h2 className="font-bold">Spending pace</h2>
        <p className="mb-2 text-xs muted">Total spent so far this month{totalBudget > 0 ? ', against an even pace through the budget' : ''}</p>
        <div className="h-60 text-slate-500 dark:text-slate-400">
          <ResponsiveContainer>
            <LineChart data={paceShown} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.15} />
              <XAxis dataKey="day" {...axis} interval="preserveStartEnd" />
              <YAxis {...axis} tickFormatter={short} width={44} />
              <Tooltip content={<ChartTip labelFormat={(d) => dateLabel(`${month}-${String(d).padStart(2, '0')}`)} />} />
              <Legend iconType="plainline" wrapperStyle={{ fontSize: 12 }} />
              <Line type="monotone" dataKey="cumulative" name="Spent so far" stroke={SPEND_COLOR} strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} connectNulls={false} />
              {totalBudget > 0 && <Line type="linear" dataKey="budget" name="Budget pace" stroke={INCOME_COLOR} strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-5">
        <section className="card lg:col-span-3">
          <h2 className="font-bold">Income vs spending</h2>
          <p className="mb-2 text-xs muted">Last 12 months</p>
          <div className="h-60 text-slate-500 dark:text-slate-400">
            <ResponsiveContainer>
              <BarChart data={trend} margin={{ top: 8, right: 4, left: -8, bottom: 0 }} barGap={2}>
                <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.15} />
                <XAxis dataKey="label" {...axis} tickFormatter={(l) => l.split(' ')[0]} />
                <YAxis {...axis} tickFormatter={short} width={44} />
                <Tooltip content={<ChartTip />} cursor={{ fill: 'currentColor', fillOpacity: 0.06 }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Income" fill={INCOME_COLOR} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
                <Bar dataKey="Spending" fill={SPEND_COLOR} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="card lg:col-span-2">
          <h2 className="mb-2 font-bold">Biggest expenses</h2>
          <ul className="divide-y divide-slate-100 text-sm dark:divide-white/5">
            {biggest.map((t) => (
              <li key={t.id} className="flex items-center gap-2 py-2">
                <Dot color={data.catMap[t.categoryId]?.color} />
                <span className="min-w-0 flex-1 truncate">{t.description || data.catMap[t.categoryId]?.name}</span>
                <span className="text-xs muted">{dateLabel(t.date)}</span>
                <span className="w-24 text-right font-semibold tabular">{money(t.amount)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

function YearReport({ year }) {
  const { data } = useData();
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);
  const rows = months.map((m) => {
    const s = summarize(inMonth(data.transactions, m), data.catMap);
    return { m, label: monthLabel(m, true).split(' ')[0], Income: round2(s.income), Spending: s.netSpent, net: s.net, count: s.count, balance: balanceAt(data.transactions, data.settings, `${m}-31`) };
  });
  const active = rows.filter((r) => r.count > 0);
  const yearTx = data.transactions.filter((t) => t.date.startsWith(String(year)));
  const ys = summarize(yearTx, data.catMap);
  const cats = Object.entries(ys.byCategory).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);

  if (!active.length) return <div className="card"><Empty title={`No transactions in ${year}`} /></div>;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-3">
        <div className="card !p-4"><div className="label">Income</div><div className="text-xl font-bold tabular">{money(ys.income)}</div></div>
        <div className="card !p-4"><div className="label">Spent</div><div className="text-xl font-bold tabular">{money(ys.netSpent)}</div><div className="text-xs muted">avg {money(ys.netSpent / active.length)}/month</div></div>
        <div className="card !p-4"><div className="label">Saved</div><div className={`text-xl font-bold tabular ${ys.net < 0 ? 'text-red-600' : ''}`}>{money(ys.net)}</div></div>
      </div>
      <section className="card">
        <h2 className="mb-2 font-bold">Income vs spending by month</h2>
        <div className="h-64 text-slate-500 dark:text-slate-400">
          <ResponsiveContainer>
            <BarChart data={rows} margin={{ top: 8, right: 4, left: -8, bottom: 0 }} barGap={2}>
              <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.15} />
              <XAxis dataKey="label" {...axis} />
              <YAxis {...axis} tickFormatter={short} width={44} />
              <Tooltip content={<ChartTip />} cursor={{ fill: 'currentColor', fillOpacity: 0.06 }} />
              <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Income" fill={INCOME_COLOR} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
              <Bar dataKey="Spending" fill={SPEND_COLOR} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card overflow-x-auto">
          <h2 className="mb-2 font-bold">Monthly summary</h2>
          <table className="w-full whitespace-nowrap text-sm [&_td:not(:first-child)]:pl-3 [&_th:not(:first-child)]:pl-3">
            <thead><tr className="text-left text-xs muted"><th className="py-1 font-semibold">Month</th><th className="text-right font-semibold">Income</th><th className="text-right font-semibold">Spent</th><th className="text-right font-semibold">Saved</th><th className="text-right font-semibold">Balance</th></tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {active.map((r) => (
                <tr key={r.m}>
                  <td className="py-1.5">{r.label}</td>
                  <td className="text-right tabular">{money(r.Income, { decimals: 0 })}</td>
                  <td className="text-right tabular">{money(r.Spending, { decimals: 0 })}</td>
                  <td className={`text-right tabular ${r.net < 0 ? 'text-red-600' : ''}`}>{money(r.net, { decimals: 0 })}</td>
                  <td className="text-right tabular muted">{money(r.balance, { decimals: 0 })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="card">
          <h2 className="mb-2 font-bold">Spending by category</h2>
          <ul className="space-y-2 text-sm">
            {cats.map(([id, v]) => (
              <li key={id}>
                <div className="flex items-center gap-2"><Dot color={data.catMap[id]?.color} /><span className="flex-1">{data.catMap[id]?.name || 'Uncategorised'}</span><span className="font-semibold tabular">{money(v)}</span></div>
                <div className="ml-4 mt-1 h-1.5 rounded-full bg-slate-100 dark:bg-white/10"><div className="h-full rounded-full" style={{ width: `${(v / cats[0][1]) * 100}%`, background: data.catMap[id]?.color }} /></div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

export default function Reports() {
  const [view, setView] = useState('month');
  const [month, setMonth] = useState(currentMonth());
  const year = Number(month.slice(0, 4));
  const years = useMemo(() => [year - 1, year, year + 1].filter((y) => y <= Number(currentMonth().slice(0, 4))), [year]);
  return (
    <div className="space-y-5">
      <PageHeader title="Reports" subtitle={view === 'month' ? monthLabel(month) : `Year ${year}`}>
        <button className="btn-secondary" onClick={() => window.print()}><Printer size={16} /> Print / PDF</button>
      </PageHeader>
      <div className="no-print flex flex-wrap items-center gap-2">
        <Segmented value={view} onChange={setView} options={[{ value: 'month', label: 'Monthly' }, { value: 'year', label: 'Yearly' }]} />
        {view === 'month' ? <MonthPicker month={month} onChange={setMonth} /> : (
          <Segmented value={String(year)} onChange={(y) => setMonth(`${y}-${month.slice(5)}`)} options={years.map((y) => ({ value: String(y), label: String(y) }))} />
        )}
      </div>
      {view === 'month' ? <MonthReport month={month} /> : <YearReport year={year} />}
    </div>
  );
}
