// Default categories match the monthly budget workbooks (Budget <Month> <Year>.xlsx).
// group: 'needs' | 'wants' | 'savings' for the 50/30/20 guide; null = left out of it.

// Colour-blind-checked categorical order (blue, orange, aqua, yellow, magenta, green, violet, red).
export const PALETTE = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
export const OTHER_COLOR = '#9ca3af';

export const DEFAULT_CATEGORIES = [
  { id: 'groceries', name: 'Groceries', kind: 'expense', group: 'needs', color: '#257de0' },
  { id: 'utilities', name: 'Utilities', kind: 'expense', group: 'needs', color: '#f47230' },
  { id: 'transport', name: 'Transport', kind: 'expense', group: 'needs', color: '#f2a600' },
  { id: 'rent', name: 'Rent', kind: 'expense', group: 'needs', color: '#ee7fac' },
  { id: 'education', name: 'Education', kind: 'expense', group: 'needs', color: '#008a17' },
  { id: 'entertainment', name: 'Entertainment', kind: 'expense', group: 'wants', color: '#00b894' },
  { id: 'shopping', name: 'Shopping', kind: 'expense', group: 'wants', color: '#6a4ce2' },
  { id: 'health', name: 'Health', kind: 'expense', group: 'needs', color: '#ec4647' },
  { id: 'giving-debt', name: 'Giving debt', kind: 'expense', group: null, color: '#78716c' },
  { id: 'paying-debt', name: 'Paying debt', kind: 'expense', group: 'savings', color: '#a8a29e' },
  { id: 'income', name: 'Income', kind: 'income', group: null, color: '#1f5c4a' },
  { id: 'allowance', name: 'Allowance', kind: 'income', group: null, color: '#2f855a' },
  { id: 'part-time', name: 'Part-time job', kind: 'income', group: null, color: '#38a169' },
  { id: 'freelance', name: 'Freelance', kind: 'income', group: null, color: '#48bb78' },
  { id: 'scholarship', name: 'Scholarship / PTPTN', kind: 'income', group: null, color: '#68d391' },
  { id: 'family', name: 'Family & gifts', kind: 'income', group: null, color: '#9ae6b4' },
].map((c, i) => ({ ...c, order: i, archived: false }));

export const PAYMENT_METHODS = ['Cash', 'Debit card', 'Credit card', 'E-wallet (TNG)', 'E-wallet (GrabPay)', 'Online banking', 'Other'];

export const DEFAULT_SETTINGS = {
  id: 'settings',
  currency: 'RM',
  openingBalance: 0,
  openingDate: null,
  autoLockMinutes: 10,
  theme: 'system',
};

export const GROUP_LABELS = { needs: 'Needs (50%)', wants: 'Wants (30%)', savings: 'Savings & debt (20%)' };
export const GROUP_SHARE = { needs: 0.5, wants: 0.3, savings: 0.2 };

export const slug = (s) => s.toLowerCase().trim().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'category';
