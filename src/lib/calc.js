import { monthOf, round2, addMonths, daysInMonth, dateInMonth, today, currentMonth } from './format';

// Money received under a spending category (a friend paying back their share) is a payback:
// it reduces that category's spending instead of counting as new income.
export const isPayback = (t, catMap) => t.type === 'income' && catMap[t.categoryId]?.kind === 'expense';

export function summarize(transactions, catMap) {
  const s = { income: 0, paybacks: 0, spent: 0, byCategory: {}, incomeBySource: {}, count: 0 };
  for (const t of transactions) {
    s.count += 1;
    if (t.type === 'expense') {
      s.spent += t.amount;
      s.byCategory[t.categoryId] = (s.byCategory[t.categoryId] || 0) + t.amount;
    } else if (isPayback(t, catMap)) {
      s.paybacks += t.amount;
      s.byCategory[t.categoryId] = (s.byCategory[t.categoryId] || 0) - t.amount;
    } else {
      s.income += t.amount;
      s.incomeBySource[t.categoryId] = (s.incomeBySource[t.categoryId] || 0) + t.amount;
    }
  }
  s.netSpent = round2(s.spent - s.paybacks);
  s.net = round2(s.income - s.netSpent);
  return s;
}

export const inMonth = (transactions, month) => transactions.filter((t) => monthOf(t.date) === month);

/** Cash balance at the end of `date` (inclusive). */
export function balanceAt(transactions, settings, date = '9999-12-31') {
  let b = Number(settings.openingBalance) || 0;
  for (const t of transactions) {
    if (t.date > date) continue;
    if (settings.openingDate && t.date < settings.openingDate) continue;
    b += t.type === 'income' ? t.amount : -t.amount;
  }
  return round2(b);
}

/**
 * Unspent money a category brings into `month` (CR-001).
 * Rollover switched on in a month passes what is left at the end of it to the next month.
 * Only completed months count, and overspending is not carried over.
 */
export function carryOver(month, categoryId, { budgets, transactions, catMap }, now = currentMonth()) {
  const prev = addMonths(month, -1);
  if (prev >= now || !budgets[prev]?.rollover?.[categoryId]) return 0;
  const prevLimit = budgets[prev]?.limits?.[categoryId];
  if (prevLimit == null) return 0;
  const available = prevLimit + carryOver(prev, categoryId, { budgets, transactions, catMap }, now);
  const spent = Math.max(0, summarize(inMonth(transactions, prev), catMap).byCategory[categoryId] || 0);
  return Math.max(0, round2(available - spent));
}

/** Carried-over amount for every category with a limit in `month`, by category id. */
export const carryOvers = (month, data) =>
  Object.fromEntries(Object.keys(data.budgets[month]?.limits || {}).map((id) => [id, carryOver(month, id, data)]));

export function budgetRows(month, budgets, categories, stats, carry = {}) {
  const limits = budgets[month]?.limits || {};
  return categories
    .filter((c) => c.kind === 'expense' && (!c.archived || limits[c.id] != null || stats.byCategory[c.id]))
    .map((c) => {
      const carried = carry[c.id] || 0;
      const limit = round2((Number(limits[c.id]) || 0) + carried);
      const spent = round2(stats.byCategory[c.id] || 0);
      const used = limit > 0 ? (spent / limit) * 100 : spent > 0 ? Infinity : 0;
      return { category: c, limit, carried, spent, left: round2(limit - spent), used, hasLimit: limits[c.id] != null };
    });
}

export const budgetStatus = (row) => {
  if (row.limit <= 0 && row.spent <= 0) return 'idle';
  if (row.used >= 100) return 'over';
  if (row.used >= 80) return 'warn';
  return 'ok';
};

// ---------- Bills ----------
/** The period key and due date of a bill for a given month (null if a yearly bill isn't due that month). */
export function billDue(bill, month) {
  if (bill.frequency === 'yearly') {
    const m = Number(month.slice(5, 7));
    if (m !== Number(bill.dueMonth || 1)) return null;
    return { period: month.slice(0, 4), date: dateInMonth(month, bill.dueDay) };
  }
  return { period: month, date: dateInMonth(month, bill.dueDay) };
}

/** Unpaid bill occurrences from `fromMonth` up to `days` ahead of today, overdue ones included. */
export function upcomingBills(bills, days = 30, fromMonth = currentMonth()) {
  const out = [];
  const limit = new Date(); limit.setDate(limit.getDate() + days);
  const end = monthOf(`${limit.getFullYear()}-${String(limit.getMonth() + 1).padStart(2, '0')}-01`);
  for (const b of bills) {
    if (b.active === false) continue;
    // Start from the bill's first month so unpaid bills from earlier months stay visible.
    const start = b.startMonth && b.startMonth < fromMonth ? b.startMonth : fromMonth;
    for (let m = start; m <= end; m = addMonths(m, 1)) {
      const due = billDue(b, m);
      if (!due || b.paid?.[due.period]) continue;
      if (b.startMonth && m < b.startMonth) continue;
      const daysLeft = Math.round((new Date(due.date) - new Date(today())) / 86400000);
      if (daysLeft <= days) out.push({ bill: b, ...due, daysLeft });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export const monthlyBillTotal = (bills) =>
  round2(bills.filter((b) => b.active !== false).reduce((s, b) => s + (b.frequency === 'yearly' ? b.amount / 12 : b.amount), 0));

// ---------- Goals ----------
export function goalProgress(goal) {
  const saved = round2((goal.contributions || []).reduce((s, c) => s + c.amount, 0));
  const left = Math.max(0, round2(goal.target - saved));
  const pctDone = goal.target > 0 ? Math.min(100, (saved / goal.target) * 100) : 0;
  let monthsLeft = null; let perMonth = null;
  if (goal.targetDate && left > 0) {
    const now = currentMonth();
    const tgt = monthOf(goal.targetDate);
    monthsLeft = 0;
    for (let m = now; m <= tgt; m = addMonths(m, 1)) monthsLeft += 1;
    perMonth = monthsLeft > 0 ? round2(left / monthsLeft) : left;
  }
  return { saved, left, pct: pctDone, monthsLeft, perMonth, done: left <= 0 };
}

export const dailySeries = (transactions, month, catMap) => {
  const n = daysInMonth(month);
  const days = Array.from({ length: n }, (_, i) => ({ day: i + 1, spent: 0 }));
  for (const t of transactions) {
    if (monthOf(t.date) !== month) continue;
    const d = Number(t.date.slice(8, 10)) - 1;
    if (t.type === 'expense') days[d].spent += t.amount;
    else if (isPayback(t, catMap)) days[d].spent -= t.amount;
  }
  let cum = 0;
  return days.map((d) => { cum += d.spent; return { ...d, spent: round2(d.spent), cumulative: round2(cum) }; });
};
