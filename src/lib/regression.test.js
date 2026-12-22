// Behaviour that must stay the same between v1.0 and v2.0 (CR-001).
// This file also passes on the v1.0 source.
import { describe, expect, it } from 'vitest';
import { balanceAt, billDue, budgetRows, budgetStatus, goalProgress, inMonth, isPayback, summarize } from './calc';
import { buildWorkbook, parseImportFile } from './importExport';

const categories = [
  { id: 'food', name: 'Food', kind: 'expense', group: 'needs', order: 0, archived: false },
  { id: 'fun', name: 'Fun', kind: 'expense', group: 'wants', order: 1, archived: false },
  { id: 'pay', name: 'Pay', kind: 'income', group: null, order: 2, archived: false },
];
const catMap = Object.fromEntries(categories.map((c) => [c.id, c]));
const tx = (id, type, amount, date, categoryId) => ({ id, type, amount, date, categoryId, description: id });
const transactions = [
  tx('a', 'income', 1000, '2026-10-01', 'pay'), tx('b', 'expense', 80, '2026-10-05', 'food'),
  tx('c', 'income', 20, '2026-10-06', 'food'), tx('d', 'expense', 120, '2026-11-02', 'fun'),
];
const settings = { currency: 'RM', openingBalance: 100, openingDate: '2026-10-01' };
const budgets = { '2026-10': { id: '2026-10', month: '2026-10', limits: { food: 100, fun: 50 } } };
const jsonFile = (o) => ({ name: 'b.json', text: async () => JSON.stringify(o) });

describe('regression: v1.0 behaviour', () => {
  it('RT-01 balance = opening + in - out', () => expect(balanceAt(transactions, settings)).toBe(920));
  it('RT-02 payback lowers spending and is not income', () => {
    expect(isPayback(transactions[2], catMap)).toBe(true);
    const s = summarize(inMonth(transactions, '2026-10'), catMap);
    expect([s.income, s.netSpent, s.net]).toEqual([1000, 60, 940]);
  });
  it('RT-03 budget row without rollover', () => {
    const s = summarize(inMonth(transactions, '2026-10'), catMap);
    const r = budgetRows('2026-10', budgets, categories, s)[0];
    expect([r.limit, r.spent, r.left, r.used]).toEqual([100, 60, 40, 60]);
  });
  it('RT-04 warning at 80%, over at 100%', () => {
    expect([79.9, 80, 99.9, 100].map((used) => budgetStatus({ limit: 10, spent: 1, used }))).toEqual(['ok', 'warn', 'warn', 'over']);
  });
  it('RT-05 bill due date is clamped to month length', () => expect(billDue({ dueDay: 31 }, '2026-11').date).toBe('2026-11-30'));
  it('RT-06 goal progress', () => expect(goalProgress({ target: 200, contributions: [{ amount: 50 }] }).pct).toBe(25));
  it('RT-07 v1 backup restores every collection', async () => {
    const meta = [{ id: 'settings', ...settings }];
    const p = await parseImportFile(jsonFile({ app: 'finance', version: 1, data: { meta, categories, transactions, budgets: Object.values(budgets), goals: [{ id: 'g' }], bills: [{ id: 'b' }], recurring: [{ id: 'r' }] } }), { transactions: [] });
    expect([p.transactions.length, p.categories.length, p.budgets.length, p.goals.length, p.bills.length, p.recurring.length]).toEqual([4, 3, 1, 1, 1, 1]);
    expect(p.settings.openingBalance).toBe(100);
  });
  it('RT-08 Excel BUDGET column holds the limit the user typed', () => {
    // September leaves RM 70 to roll over, but October must still export the typed RM 100.
    const all = { '2026-09': { limits: { food: 70 }, rollover: { food: true } }, ...budgets };
    const { wb } = buildWorkbook({ transactions, categories, catMap, budgets: all, settings });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const [cell] = Object.entries(sheet).find(([k, c]) => k.startsWith('I') && c.v === 'Food');
    expect(sheet[`K${cell.slice(1)}`].v).toBe(100);
  });
});
