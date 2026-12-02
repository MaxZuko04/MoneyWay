import { Paperclip, Repeat, Receipt } from 'lucide-react';
import { Dot } from './ui';
import { dateLabel, money, today } from '../lib/format';
import { isPayback } from '../lib/calc';
import { useData } from '../store/DataProvider';

export default function TransactionList({ items, onSelect, grouped = true, limit }) {
  const { data } = useData();
  const list = limit ? items.slice(0, limit) : items;
  const groups = [];
  for (const t of list) {
    const g = groups[groups.length - 1];
    if (grouped && g && g.date === t.date) g.items.push(t);
    else groups.push({ date: t.date, items: [t] });
  }
  const dayTotal = (items) => items.reduce((s, t) => s + (t.type === 'expense' ? -t.amount : isPayback(t, data.catMap) ? t.amount : 0), 0);

  return (
    <div className="divide-y divide-slate-100 dark:divide-white/5">
      {groups.map((g) => (
        <div key={g.date + g.items[0].id} className="py-1">
          {grouped && (
            <div className="flex justify-between px-1 pb-1 pt-2 text-xs font-semibold muted">
              <span>{g.date === today() ? 'Today' : dateLabel(g.date, { weekday: true, year: g.date.slice(0, 4) !== today().slice(0, 4) })}</span>
              {dayTotal(g.items) !== 0 && <span className="tabular">{money(dayTotal(g.items))}</span>}
            </div>
          )}
          {g.items.map((t) => {
            const c = data.catMap[t.categoryId];
            const payback = isPayback(t, data.catMap);
            return (
              <button key={t.id} onClick={() => onSelect?.(t)}
                className="flex w-full items-center gap-3 rounded-xl px-1 py-2 text-left transition hover:bg-slate-50 dark:hover:bg-white/5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white" style={{ background: c?.color || '#94a3b8' }}>
                  {(c?.name || '?').slice(0, 1)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 truncate font-medium">
                    <span className="truncate">{t.description || c?.name || 'Uncategorised'}</span>
                    {t.receipt && <Paperclip size={12} className="shrink-0 muted" />}
                    {t.recurringId && <Repeat size={12} className="shrink-0 muted" />}
                    {t.billId && <Receipt size={12} className="shrink-0 muted" />}
                  </span>
                  <span className="flex items-center gap-1.5 truncate text-xs muted">
                    <Dot color={c?.color} size={6} />{c?.name || 'Uncategorised'}{payback && ' · payback'}{t.method && ` · ${t.method}`}
                    {!grouped && ` · ${dateLabel(t.date)}`}
                  </span>
                </span>
                <span className={`shrink-0 font-semibold tabular ${t.type === 'income' ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>
                  {t.type === 'income' ? '+' : '−'}{money(t.amount).replace('-', '')}
                </span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
