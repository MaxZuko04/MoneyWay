import { describe, expect, it } from 'vitest';
import { budgetRows, carryOver, carryOvers, inMonth, summarize } from './calc';
import { BACKUP_VERSION, migrateBackup } from './backup';

const categories = [{ id: 'food', name: 'Food', kind: 'expense' }];
const catMap = { food: categories[0] };
const spend = (date, amount) => ({ type: 'expense', categoryId: 'food', date, amount });
const budget = (month, limit, on) => ({ id: month, month, limits: { food: limit }, rollover: on ? { food: true } : {} });
const setup = (budgets, transactions = []) => ({ catMap, transactions, budgets: Object.fromEntries(budgets.map((b) => [b.id, b])) });

describe('budget rollover (CR-001)', () => {
  it('meets the acceptance criteria: RM 300 limit, RM 250 spent, next limit RM 350', () => {
    const data = setup([budget('2026-10', 300, true), budget('2026-11', 300)], [spend('2026-10-05', 250)]);
    const stats = summarize(inMonth(data.transactions, '2026-11'), catMap);
    const [row] = budgetRows('2026-11', data.budgets, categories, stats, carryOvers('2026-11', data));
    expect(row.carried).toBe(50);
    expect(row.limit).toBe(350);
    expect(data.budgets['2026-11'].limits.food).toBe(300);
  });

  it('is off by default (FR-1)', () => {
    const data = setup([budget('2026-10', 100), budget('2026-11', 100)]);
    expect(carryOver('2026-11', 'food', data)).toBe(0);
  });

  it('accumulates from the month it was switched on, across a new year (FR-2)', () => {
    const data = setup(
      [budget('2026-10', 100), budget('2026-11', 100, true), budget('2026-12', 100, true), budget('2027-01', 100, true)],
      [spend('2026-11-05', 80), spend('2026-12-05', 90)],
    );
    expect(carryOver('2026-11', 'food', data, '2027-01')).toBe(0);
    expect(carryOver('2026-12', 'food', data, '2027-01')).toBe(20);
    expect(carryOver('2027-01', 'food', data, '2027-01')).toBe(30);
  });

  it('does not carry overspending forward (FR-3)', () => {
    const data = setup([budget('2026-10', 100, true), budget('2026-11', 100)], [spend('2026-10-05', 150)]);
    expect(carryOver('2026-11', 'food', data)).toBe(0);
  });

  it('ignores a month that is not finished yet (FR-4)', () => {
    const data = setup([budget('2026-10', 100, true), budget('2026-11', 100)]);
    expect(carryOver('2026-11', 'food', data, '2026-10')).toBe(0);
    expect(carryOver('2026-11', 'food', data, '2026-11')).toBe(100);
  });
});

describe('backup format v2 (FR-6)', () => {
  it('upgrades a v1 backup and keeps its limits', () => {
    const data = migrateBackup({ version: 1, data: { budgets: [{ id: '2026-10', month: '2026-10', limits: { food: 100 } }] } });
    expect(data.budgets[0]).toEqual({ id: '2026-10', month: '2026-10', limits: { food: 100 }, rollover: {} });
  });

  it('keeps rollover settings in a v2 backup', () => {
    const data = { budgets: [budget('2026-11', 100, true)] };
    expect(migrateBackup({ version: 2, data })).toEqual(data);
  });

  it('refuses a backup from a newer version', () => {
    expect(() => migrateBackup({ version: BACKUP_VERSION + 1, data: {} })).toThrow('newer version');
  });
});
