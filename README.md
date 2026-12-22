# Finance – Personal Budgeting Web App

A personal budgeting app that runs on phone, laptop and any browser. It can be installed on the phone home screen (PWA) and keeps working offline. Built from the plan in `Finance.docx`.

## The 8 modules

| # | Module | What it does |
|---|--------|--------------|
| 1 | Authentication & security | Email/password or Google sign-in (Firebase), PIN lock per device, auto-lock or sign-out after inactivity, password reset |
| 2 | Dashboard | Balance, this month's income and spending, budget left, alerts (over budget, bills due), recent transactions, upcoming bills, goals |
| 3 | Income | Income by source, paybacks from friends, 6-month history, monthly repeats (e.g. allowance added automatically) |
| 4 | Expenses | Add/edit/delete with category, payment method (cash, card, TNG, GrabPay…) and receipt photo; search and filter by date, category, method |
| 5 | Budget | Monthly limit per category, copy last month, warnings at 80% and 100%, month-pace marker, 50/30/20 guide, optional rollover of unspent money to the next month |
| 6 | Savings goals | Target amount and date, contributions and withdrawals, progress, suggested saving per month |
| 7 | Bills | Monthly/yearly bills, due reminders, one tap “Paid” records the expense, fixed vs flexible spending |
| 8 | Reports & data | Category donut and summary, spending pace, income vs spending (12 months), yearly report, print to PDF, import Excel/CSV, export Excel/CSV, full JSON backup and restore |

### How money is counted (same rules as the Excel budget sheets)
- **Income** category = new money.
- Money received under a **spending category** (a friend paying back their share) is a **payback**: it lowers that category's spending instead of counting as income.
- **Balance** = opening balance + all money in − all money out.
- Savings goal contributions are set aside from the balance and are not counted as spending.

## Importing the monthly budget workbooks
Settings → Import → choose `Budget October 2026.xlsx`, `Budget November 2026.xlsx`, … (several at once is fine). The importer reads:
- `DATE | DESCRIPTION | CATEGORY | INCOME (RM) | DEBITS (RM)` rows as transactions
- the `Opening balance` row of the earliest month as the opening balance
- the `BUDGET (RM)` column of the summary block as that month's budget

Importing the same file again replaces those records instead of doubling them. Export → Excel writes the same layout back, one sheet per month.

## Run it on your computer

Needs [Node.js](https://nodejs.org) 22 or newer.

```powershell
cd MoneyWay
npm ci
npm run dev
```

Open http://localhost:5173. To open it on your phone on the same Wi-Fi, use the `Network:` address that `npm run dev` prints.

Run the automated tests with `npm test`.

Without Firebase settings the app runs in **this device only** mode: data is saved in the browser (localStorage), and there is no login. That is fine for trying it, but phone and laptop will not share data.

## Sync between phone and laptop (Firebase, free plan)

1. Go to https://console.firebase.google.com → **Add project** (Google Analytics not needed).
2. **Build → Authentication → Get started** → enable **Email/Password** and **Google**.
3. **Build → Firestore Database → Create database** → production mode → region `asia-southeast1` (Singapore).
4. **Project settings → Your apps → Web (</>)** → register the app → copy the config values.
5. In the project folder copy `.env.example` to `.env` and paste the values.
6. Publish the security rules (only you can read your data):
   ```powershell
   npm install -g firebase-tools
   firebase login
   firebase use --add        # pick your project
   firebase deploy --only firestore:rules
   ```
7. `npm run dev` again → create your account → Settings → Import your workbooks (or a backup).

## Put it online (open from anywhere)

```powershell
npm run build
firebase deploy --only hosting
```
You get `https://<project>.web.app`. Add that domain under Authentication → Settings → Authorized domains if Google sign-in complains. (Vercel or Netlify also work: build command `npm run build`, output folder `dist`, and add the same `VITE_FIREBASE_*` values as environment variables.)

**Install on phone:** open the site → Chrome (Android): menu → *Add to Home screen*; Safari (iPhone): Share → *Add to Home Screen*.

## Privacy — before pushing to GitHub
- `.gitignore` blocks `.env`, `*.xlsx`, `*.csv`, `*.pdf` and backup files, so real money records stay out of the repository.
- This repository is **public** for coursework. Never commit `.env` or real budget files. The Firebase web config in `.env` is not a password, but there is no reason to publish it.
- Your data lives in Firestore under `users/<your id>/`, protected by `firestore.rules`.

## Project structure
```
MoneyWay/
  src/
    lib/          format (money, dates), calc (totals, budgets, bills, goals), importExport, defaults, firebase
    store/        AuthProvider (login, PIN, auto-lock), DataProvider (data + actions), adapters (localStorage / Firestore)
    components/   Layout (sidebar + mobile bar), TransactionForm, TransactionList, ui
    pages/        Dashboard, Transactions (income & expenses), Budget, Goals, Bills, Reports, Settings, Login, LockScreen
  firestore.rules, firebase.json, vite.config.js (PWA)
```

Data collections per user: `transactions`, `categories`, `budgets` (one per month), `goals`, `bills`, `recurring`, `meta/settings`.

## Tech
React 19 + Vite, Tailwind CSS 4, vite-plugin-pwa, Firebase Auth + Firestore (offline cache), Recharts, SheetJS, lucide icons.
