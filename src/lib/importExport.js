import * as XLSX from 'xlsx';
import { monthOf, round2, toISODate, monthLabel, addMonths } from './format';
import { PALETTE, slug } from './defaults';
import { BACKUP_VERSION, migrateBackup } from './backup';
import { balanceAt, budgetRows, isPayback, summarize, inMonth } from './calc';

// ---------------------------------------------------------------------------
// Import
// Understands:
//  1. The monthly budget workbooks: MONTH | DATE | DESCRIPTION | CATEGORY | INCOME (RM) | DEBITS (RM) | BALANCE (RM),
//     with a summary block (CATEGORY | ... | BUDGET (RM) | LEFT) to the right.
//  2. CSV/Excel exported by this app: Date | Type | Category | Description | Amount | Method.
//  3. A full JSON backup made by this app.
// ---------------------------------------------------------------------------

const SKIP_SUMMARY = new Set(['opening balance', 'income', 'total spending', 'ending balance', 'uncategorised spending', 'uncategorized spending']);

const hash = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
};

function toDate(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date && !Number.isNaN(v)) return toISODate(new Date(v.getTime() + 6 * 3600000)); // absorb rounding to the second
  if (typeof v === 'number') { const d = XLSX.SSF.parse_date_code(v); return d ? `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}` : null; }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/); // day/month/year, as used in Malaysia
  if (m) { const y = m[3].length === 2 ? `20${m[3]}` : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  return null;
}
const num = (v) => {
  if (v == null || v === '') return 0;
  if (typeof v === 'number') return v;
  const n = Number(String(v).replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
};
const norm = (h) => String(h ?? '').trim().toUpperCase();

function findHeader(rows) {
  for (let i = 0; i < Math.min(rows.length, 10); i += 1) {
    const h = rows[i].map(norm);
    const col = (pred, from = 0) => h.findIndex((x, j) => j >= from && pred(x));
    const date = col((x) => x === 'DATE');
    const cat = col((x) => x === 'CATEGORY');
    if (date < 0 || cat < 0) continue;
    const income = col((x) => x.startsWith('INCOME'));
    const debits = col((x) => x.startsWith('DEBIT') || x.startsWith('EXPENSE') || x.startsWith('SPENT'));
    const amount = col((x) => x.startsWith('AMOUNT'));
    const type = col((x) => x === 'TYPE');
    if ((income < 0 || debits < 0) && (amount < 0 || type < 0)) continue;
    const sumCat = col((x) => x === 'CATEGORY', Math.max(date, cat, income, debits) + 1);
    return {
      row: i, date, cat, income, debits, amount, type,
      desc: col((x) => x.startsWith('DESCRIPTION') || x === 'NOTE' || x === 'DETAILS'),
      method: col((x) => x.startsWith('METHOD') || x.startsWith('PAID WITH') || x.startsWith('PAYMENT')),
      sumCat, budget: sumCat >= 0 ? col((x) => x.startsWith('BUDGET'), sumCat) : -1,
    };
  }
  return null;
}

export async function parseImportFile(file, data) {
  if (file.name.toLowerCase().endsWith('.json')) return parseBackup(await file.text());
  const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true });

  const catByName = Object.fromEntries(data.categories.map((c) => [c.name.toLowerCase(), c]));
  const newCats = {};
  let colorIdx = data.categories.length;
  const usedColors = new Set(data.categories.map((c) => c.color));
  const nextColor = () => {
    const free = PALETTE.find((c) => !usedColors.has(c)) || PALETTE[colorIdx % PALETTE.length];
    usedColors.add(free);
    return free;
  };
  const categoryFor = (name, incomeOnly) => {
    const key = name.trim().toLowerCase();
    if (catByName[key]) return catByName[key];
    let id = slug(name);
    while (data.catMap[id] || Object.values(newCats).some((c) => c.id === id && c.name.toLowerCase() !== key)) id += '-2';
    const c = { id, name: name.trim(), kind: incomeOnly ? 'income' : 'expense', group: null, color: nextColor(), order: 100 + colorIdx++, archived: false };
    newCats[key] = c; catByName[key] = c;
    return c;
  };

  const transactions = [];
  const budgets = [];
  const openings = [];
  const warnings = [];
  const seen = {};

  for (const name of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null });
    const h = findHeader(rows);
    if (!h) continue;
    // Category kind: a category used only for money in (like "Income") is an income source.
    const usage = {};
    for (const r of rows.slice(h.row + 1)) {
      const c = String(r[h.cat] ?? '').trim().toLowerCase();
      if (!c) continue;
      usage[c] ||= { inc: 0, exp: 0 };
      if (h.type >= 0) (norm(r[h.type]).startsWith('INC') ? usage[c].inc++ : usage[c].exp++);
      else { if (num(r[h.income]) > 0) usage[c].inc++; if (num(r[h.debits]) > 0) usage[c].exp++; }
    }
    const sheetMonths = {};
    rows.slice(h.row + 1).forEach((r, idx) => {
      const date = toDate(r[h.date]);
      const catName = String(r[h.cat] ?? '').trim();
      if (!date) { if (catName || num(r[h.income]) || num(r[h.debits])) warnings.push(`${name} row ${h.row + idx + 2}: no valid date, skipped`); return; }
      sheetMonths[monthOf(date)] = (sheetMonths[monthOf(date)] || 0) + 1;
      const desc = String(r[h.desc] ?? '').trim();
      if (catName.toLowerCase() === 'opening balance') { openings.push({ date, amount: num(r[h.income]) || num(r[h.amount]) }); return; }
      const entries = [];
      if (h.type >= 0) {
        const amt = Math.abs(num(r[h.amount]));
        if (amt > 0) entries.push({ type: norm(r[h.type]).startsWith('INC') ? 'income' : 'expense', amount: amt });
      } else {
        if (num(r[h.income]) > 0) entries.push({ type: 'income', amount: num(r[h.income]) });
        if (num(r[h.debits]) > 0) entries.push({ type: 'expense', amount: num(r[h.debits]) });
      }
      for (const e of entries) {
        const u = usage[catName.toLowerCase()] || { inc: 0, exp: 0 };
        const cat = catName ? categoryFor(catName, u.inc > 0 && u.exp === 0 && /income|salary|allowance|gaji|elaun/i.test(catName)) : categoryFor('Uncategorised', false);
        const base = `${date}|${desc}|${cat.id}|${e.type}|${round2(e.amount)}`;
        seen[base] = (seen[base] || 0) + 1;
        transactions.push({
          id: `imp_${date.replace(/-/g, '')}_${hash(base)}_${seen[base]}`,
          type: e.type, amount: round2(e.amount), date, categoryId: cat.id, description: desc,
          method: h.method >= 0 ? String(r[h.method] ?? '').trim() : '', createdAt: Date.now() + idx,
        });
      }
    });
    // Budgets from the summary block.
    if (h.sumCat >= 0 && h.budget >= 0) {
      const month = Object.entries(sheetMonths).sort((a, b) => b[1] - a[1])[0]?.[0];
      if (month) {
        const limits = {};
        for (const r of rows.slice(h.row + 1)) {
          const cn = String(r[h.sumCat] ?? '').trim();
          const v = r[h.budget];
          if (!cn || SKIP_SUMMARY.has(cn.toLowerCase()) || typeof v !== 'number' || v <= 0 || cn.length > 40) continue;
          limits[categoryFor(cn, false).id] = round2(v);
        }
        if (Object.keys(limits).length) budgets.push({ id: month, month, limits });
      }
    }
  }

  openings.sort((a, b) => a.date.localeCompare(b.date));
  const firstTx = transactions.reduce((m, t) => (t.date < m ? t.date : m), '9999');
  const existingFirst = data.transactions.reduce((m, t) => (t.date < m ? t.date : m), '9999');
  // Only the earliest opening balance counts; later months carry the balance over.
  const settings = openings[0] && openings[0].date <= firstTx && openings[0].date <= existingFirst
    ? { openingBalance: round2(openings[0].amount), openingDate: openings[0].date } : undefined;

  const months = [...new Set(transactions.map((t) => monthOf(t.date)))].sort();
  const existing = new Set(data.transactions.map((t) => t.id));
  return {
    kind: 'sheet', transactions, budgets, settings, categories: Object.values(newCats), warnings, months,
    duplicates: transactions.filter((t) => existing.has(t.id)).length,
  };
}

function parseBackup(text) {
  let j;
  try { j = JSON.parse(text); } catch { throw new Error('This is not a valid backup file.'); }
  if (j?.app !== 'finance' || !j.data) throw new Error('This JSON file is not a Finance backup.');
  const d = migrateBackup(j);
  const settings = (d.meta || []).find((m) => m.id === 'settings');
  return {
    kind: 'backup', exportedAt: j.exportedAt,
    transactions: d.transactions || [], categories: d.categories || [], budgets: d.budgets || [],
    goals: d.goals || [], bills: d.bills || [], recurring: d.recurring || [], settings, warnings: [],
    months: [...new Set((d.transactions || []).map((t) => monthOf(t.date)))].sort(), duplicates: 0,
  };
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------
const download = (blob, name) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
const stamp = () => toISODate(new Date());
const asDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };

/** One sheet per month, in the same layout as the monthly budget workbooks. */
export function buildWorkbook(data, { from, to } = {}) {
  const months = [...new Set(data.transactions.map((t) => monthOf(t.date)))].sort().filter((m) => (!from || m >= from) && (!to || m <= to));
  const cur = data.settings.currency;
  const wb = XLSX.utils.book_new();
  months.forEach((month, i) => {
    const tx = inMonth(data.transactions, month).sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt || 0) - (b.createdAt || 0));
    let bal = balanceAt(data.transactions, data.settings, `${addMonths(month, -1)}-31`);
    const openingRow = i === 0 && data.settings.openingDate && monthOf(data.settings.openingDate) === month;
    const body = [[Number(month.slice(5)), asDate(openingRow ? data.settings.openingDate : `${month}-01`), 'Opening balance', 'Opening balance', bal, null, bal]];
    for (const t of tx) {
      bal = round2(bal + (t.type === 'income' ? t.amount : -t.amount));
      body.push([Number(month.slice(5)), asDate(t.date), t.description, data.catMap[t.categoryId]?.name || 'Uncategorised',
        t.type === 'income' ? t.amount : null, t.type === 'expense' ? t.amount : null, bal]);
    }
    const s = summarize(tx, data.catMap);
    const rows = budgetRows(month, data.budgets, data.categories, s).filter((r) => r.limit > 0 || r.spent !== 0);
    const summary = [
      ['Opening balance', body[0][4], null, null], ['Income', round2(s.income), null, null],
      ...rows.map((r) => [r.category.name, r.spent, r.limit || null, r.limit ? r.left : null]),
      ['Total spending', s.netSpent, rows.reduce((x, r) => x + r.limit, 0) || null, null], ['Ending balance', bal, null, null],
    ];
    const header = ['MONTH', 'DATE', 'DESCRIPTION', 'CATEGORY', `INCOME (${cur})`, `DEBITS (${cur})`, `BALANCE (${cur})`, null, 'CATEGORY', `SPENT AFTER PAYBACKS (${cur})`, `BUDGET (${cur})`, `LEFT (${cur})`];
    const aoa = [header];
    for (let r = 0; r < Math.max(body.length, summary.length); r += 1) aoa.push([...(body[r] || Array(7).fill(null)), null, ...(summary[r] || [null, null, null, null])]);
    const ws = XLSX.utils.aoa_to_sheet(aoa, { cellDates: true, dateNF: 'dd/mm/yyyy' });
    ws['!cols'] = [{ wch: 7 }, { wch: 11 }, { wch: 32 }, { wch: 16 }, { wch: 12 }, { wch: 12 }, { wch: 13 }, { wch: 3 }, { wch: 22 }, { wch: 14 }, { wch: 12 }, { wch: 12 }];
    XLSX.utils.book_append_sheet(wb, ws, monthLabel(month).slice(0, 31));
  });
  if (!months.length) throw new Error('There are no transactions to export.');
  return { wb, name: months.length === 1 ? `Budget ${monthLabel(months[0])}.xlsx` : `Finance ${months[0]} to ${months[months.length - 1]}.xlsx` };
}

export function exportWorkbook(data, range) {
  const { wb, name } = buildWorkbook(data, range);
  XLSX.writeFile(wb, name);
}

export function exportCSV(data) {
  const rows = [['Date', 'Type', 'Category', 'Description', 'Amount', 'Method', 'Payback']];
  [...data.transactions].sort((a, b) => a.date.localeCompare(b.date)).forEach((t) => rows.push([
    t.date, t.type === 'income' ? 'Income' : 'Expense', data.catMap[t.categoryId]?.name || '', t.description || '', t.amount.toFixed(2), t.method || '', isPayback(t, data.catMap) ? 'yes' : '',
  ]));
  const csv = rows.map((r) => r.map((v) => (/[",\n]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(',')).join('\r\n');
  download(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }), `finance-transactions-${stamp()}.csv`);
}

export function exportBackup(raw) {
  const payload = { app: 'finance', version: BACKUP_VERSION, exportedAt: new Date().toISOString(), data: raw };
  download(new Blob([JSON.stringify(payload)], { type: 'application/json' }), `finance-backup-${stamp()}.json`);
}

