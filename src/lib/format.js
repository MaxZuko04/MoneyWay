// Money and date helpers. Dates are stored as local 'YYYY-MM-DD' strings and months as 'YYYY-MM'.

const pad = (n) => String(n).padStart(2, '0');

export const toISODate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => toISODate(new Date());
export const monthOf = (date) => date.slice(0, 7);
export const currentMonth = () => monthOf(today());

export const parseDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d || 1);
};

export const addMonths = (month, n) => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};

export const daysInMonth = (month) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m, 0).getDate();
};

/** Date in `month` for day-of-month `day`, clamped to the month length (31 -> 30 Nov). */
export const dateInMonth = (month, day) => `${month}-${pad(Math.min(day, daysInMonth(month)))}`;

export const monthsBetween = (from, to) => {
  const out = [];
  for (let m = from; m <= to; m = addMonths(m, 1)) out.push(m);
  return out;
};

export const monthLabel = (month, short = false) =>
  parseDate(`${month}-01`).toLocaleDateString('en-MY', { month: short ? 'short' : 'long', year: 'numeric' });

export const dateLabel = (iso, opts = {}) =>
  parseDate(iso).toLocaleDateString('en-MY', { day: 'numeric', month: 'short', ...(opts.year ? { year: 'numeric' } : {}), ...(opts.weekday ? { weekday: 'short' } : {}) });

export const daysUntil = (iso) => Math.round((parseDate(iso) - parseDate(today())) / 86400000);

export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

let currencySymbol = 'RM';
export const setCurrency = (c) => { currencySymbol = c || 'RM'; };

export const money = (n, { sign = false, decimals = 2 } = {}) => {
  const v = round2(n);
  const body = Math.abs(v).toLocaleString('en-MY', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  const prefix = v < 0 ? '-' : sign && v > 0 ? '+' : '';
  return `${prefix}${currencySymbol} ${body}`;
};

export const pct = (n) => `${Math.round(n)}%`;

export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`).replace(/-/g, '').slice(0, 20);
