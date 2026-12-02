import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Cloud, CloudOff, Download, FileSpreadsheet, FileUp, LogOut, Plus, Shield, Trash2, Archive, Pencil, Smartphone, Database } from 'lucide-react';
import { useData } from '../store/DataProvider';
import { useAuth } from '../store/AuthProvider';
import { PageHeader, Modal, Field, Dot, Segmented } from '../components/ui';
import { PALETTE, GROUP_LABELS } from '../lib/defaults';
import { parseImportFile, exportWorkbook, exportCSV, exportBackup } from '../lib/importExport';
import { monthLabel, money, round2 } from '../lib/format';

function Section({ id, title, icon: Icon, children, desc }) {
  return (
    <section id={id} className="card scroll-mt-6">
      <h2 className="flex items-center gap-2 font-bold">{Icon && <Icon size={18} className="text-brand-600 dark:text-brand-300" />}{title}</h2>
      {desc && <p className="mt-0.5 text-sm muted">{desc}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function CategoryForm({ cat, onClose }) {
  const { data, saveCategory, deleteCategory, notify } = useData();
  const [c, setC] = useState(() => ({ name: '', kind: 'expense', group: 'wants', color: PALETTE[data.categories.length % PALETTE.length], order: data.categories.length, ...cat }));
  const used = cat?.id && (data.transactions.some((t) => t.categoryId === cat.id) || data.bills.some((b) => b.categoryId === cat.id));
  const submit = (e) => {
    e.preventDefault();
    if (!c.name.trim()) return;
    if (data.categories.some((x) => x.id !== c.id && x.name.toLowerCase() === c.name.trim().toLowerCase())) { notify('A category with that name exists', 'error'); return; }
    saveCategory({ ...c, name: c.name.trim(), group: c.kind === 'expense' ? c.group || null : null }); onClose();
  };
  return (
    <Modal open onClose={onClose} title={cat?.id ? 'Edit category' : 'New category'}
      footer={<>
        {cat?.id && (used
          ? <button className="btn-secondary" onClick={() => { saveCategory({ ...cat, archived: !cat.archived }); onClose(); }}><Archive size={16} />{cat.archived ? 'Restore' : 'Hide'}</button>
          : <button className="btn-danger" onClick={() => { deleteCategory(cat.id); onClose(); }}><Trash2 size={16} /> Delete</button>)}
        <button className="btn-secondary ml-auto" onClick={onClose}>Cancel</button>
        <button className="btn-primary" type="submit" form="cat-form">Save</button>
      </>}>
      <form id="cat-form" onSubmit={submit} className="space-y-3">
        <Field label="Name"><input className="input" value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} autoFocus maxLength={40} /></Field>
        {!cat?.id && <Field label="Type"><Segmented value={c.kind} onChange={(v) => setC({ ...c, kind: v })} options={[{ value: 'expense', label: 'Spending' }, { value: 'income', label: 'Income source' }]} /></Field>}
        {c.kind === 'expense' && (
          <Field label="50/30/20 group">
            <select className="input" value={c.group || ''} onChange={(e) => setC({ ...c, group: e.target.value || null })}>
              {Object.entries(GROUP_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              <option value="">Not counted</option>
            </select>
          </Field>
        )}
        <div>
          <span className="label">Colour</span>
          <div className="flex flex-wrap gap-2">
            {[...PALETTE, '#78716c', '#a8a29e', '#1f5c4a', '#38a169'].map((col) => (
              <button type="button" key={col} onClick={() => setC({ ...c, color: col })} aria-label={col}
                className={`h-8 w-8 rounded-full ring-offset-2 dark:ring-offset-[#17201d] ${c.color === col ? 'ring-2 ring-slate-500' : ''}`} style={{ background: col }} />
            ))}
          </div>
        </div>
        {used && <p className="text-xs muted">This category has transactions, so it can be hidden but not deleted.</p>}
      </form>
    </Modal>
  );
}

function ImportPanel() {
  const { data, importAll, notify } = useData();
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef();

  const onFile = async (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = '';
    if (!files.length) return;
    setBusy(true); setError('');
    try {
      const parts = [];
      for (const f of files) parts.push({ name: f.name, ...(await parseImportFile(f, data)) });
      const merged = parts.reduce((m, p) => ({
        files: [...m.files, p.name],
        kind: p.kind === 'backup' ? 'backup' : m.kind,
        transactions: [...m.transactions, ...p.transactions],
        categories: [...m.categories, ...p.categories.filter((c) => !m.categories.some((x) => x.id === c.id))],
        budgets: [...m.budgets, ...p.budgets],
        goals: [...m.goals, ...(p.goals || [])], bills: [...m.bills, ...(p.bills || [])], recurring: [...m.recurring, ...(p.recurring || [])],
        settings: p.settings && (!m.settings || (p.settings.openingDate || '') < (m.settings.openingDate || '9999')) ? p.settings : m.settings,
        warnings: [...m.warnings, ...p.warnings], duplicates: m.duplicates + p.duplicates,
      }), { files: [], kind: 'sheet', transactions: [], categories: [], budgets: [], goals: [], bills: [], recurring: [], settings: undefined, warnings: [], duplicates: 0 });
      merged.months = [...new Set(merged.transactions.map((t) => t.date.slice(0, 7)))].sort();
      if (!merged.transactions.length && !merged.budgets.length) throw new Error('No transactions found. The sheet needs DATE, CATEGORY and INCOME/DEBITS (or Type/Amount) columns.');
      setPreview(merged);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  const confirmImport = async () => {
    setBusy(true);
    await importAll(preview);
    setBusy(false);
    notify(`Imported ${preview.transactions.length} transactions`);
    setPreview(null);
  };

  const totals = preview && preview.transactions.reduce((s, t) => ({ ...s, [t.type]: (s[t.type] || 0) + t.amount }), {});
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" disabled={busy} onClick={() => fileRef.current.click()}><FileUp size={16} />{busy ? 'Reading…' : 'Choose files'}</button>
        <input ref={fileRef} type="file" multiple accept=".xlsx,.xls,.csv,.json" className="hidden" onChange={onFile} />
      </div>
      <p className="mt-2 text-xs muted">You can pick several monthly workbooks at once (for example Budget October, November and December 2026). Importing the same file twice does not create duplicates.</p>
      {error && <p className="mt-2 text-sm font-medium text-red-600">{error}</p>}
      <Modal open={Boolean(preview)} onClose={() => setPreview(null)} title="Check before importing" wide
        footer={<><button className="btn-secondary ml-auto" onClick={() => setPreview(null)}>Cancel</button><button className="btn-primary" disabled={busy} onClick={confirmImport}>Import</button></>}>
        {preview && (
          <div className="space-y-3 text-sm">
            <p className="muted">{preview.files.join(', ')}</p>
            <ul className="space-y-1">
              <li><b>{preview.transactions.length}</b> transactions{preview.months.length > 0 && ` from ${monthLabel(preview.months[0])} to ${monthLabel(preview.months[preview.months.length - 1])}`}</li>
              <li>Money in {money(totals.income || 0)} · money out {money(totals.expense || 0)}</li>
              {preview.budgets.length > 0 && <li>Budgets for {preview.budgets.map((b) => monthLabel(b.month, true)).join(', ')}</li>}
              {preview.settings?.openingBalance != null && preview.kind !== 'backup' && <li>Opening balance {money(preview.settings.openingBalance)} on {preview.settings.openingDate}</li>}
              {preview.categories.length > 0 && <li>New categories: {preview.categories.map((c) => c.name).join(', ')}</li>}
              {preview.goals.length + preview.bills.length > 0 && <li>{preview.goals.length} goals, {preview.bills.length} bills</li>}
              {preview.duplicates > 0 && <li className="text-amber-700 dark:text-amber-300">{preview.duplicates} were imported before and will be replaced, not doubled.</li>}
            </ul>
            {preview.warnings.length > 0 && (
              <details className="rounded-xl bg-amber-50 p-3 text-amber-900 dark:bg-amber-500/10 dark:text-amber-100">
                <summary className="cursor-pointer font-semibold">{preview.warnings.length} rows skipped</summary>
                <ul className="mt-1 list-disc pl-5 text-xs">{preview.warnings.slice(0, 30).map((w) => <li key={w}>{w}</li>)}</ul>
              </details>
            )}
            <div className="max-h-56 overflow-auto rounded-xl ring-1 ring-slate-900/5 dark:ring-white/10">
              <table className="w-full text-xs">
                <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                  {preview.transactions.slice(0, 40).map((t) => (
                    <tr key={t.id}><td className="px-2 py-1 muted">{t.date}</td><td className="px-2">{t.description}</td>
                      <td className="px-2 muted">{(data.catMap[t.categoryId] || preview.categories.find((c) => c.id === t.categoryId))?.name}</td>
                      <td className={`px-2 text-right tabular ${t.type === 'income' ? 'text-emerald-600' : ''}`}>{t.type === 'income' ? '+' : '−'}{t.amount.toFixed(2)}</td></tr>
                  ))}
                </tbody>
              </table>
              {preview.transactions.length > 40 && <p className="p-2 text-center text-xs muted">…and {preview.transactions.length - 40} more</p>}
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

export default function Settings() {
  const { data, saveSettings, deleteEverything, notify } = useData();
  const { cloud, user, logout, pinSet, setPin } = useAuth();
  const [catForm, setCatForm] = useState(null);
  const [pinForm, setPinForm] = useState(null);
  const [wipe, setWipe] = useState('');
  const [showWipe, setShowWipe] = useState(false);
  const [opening, setOpening] = useState({ amount: String(data.settings.openingBalance ?? 0), date: data.settings.openingDate || '' });
  const location = useLocation();
  useEffect(() => { if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView(); }, [location.hash]);

  const s = data.settings;
  useEffect(() => { setOpening({ amount: String(s.openingBalance ?? 0), date: s.openingDate || '' }); }, [s.openingBalance, s.openingDate]);
  const rawBackup = () => ({
    meta: [s], categories: data.categories, transactions: data.transactions, budgets: Object.values(data.budgets),
    goals: data.goals, bills: data.bills, recurring: data.recurring,
  });
  const tryExport = (fn) => { try { fn(); } catch (e) { notify(e.message, 'error'); } };

  return (
    <div className="space-y-5">
      <PageHeader title="Settings" subtitle="Account, categories, and your data" />

      <Section title="Account & security" icon={Shield}>
        <div className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 text-sm dark:bg-white/5">
          {cloud ? <Cloud size={18} className="mt-0.5 shrink-0 text-brand-600" /> : <CloudOff size={18} className="mt-0.5 shrink-0 text-amber-600" />}
          <div className="flex-1">
            {cloud ? <>Signed in as <b>{user.email}</b>. Your data syncs across your phone, laptop and browser.</>
              : <>Data is saved <b>in this browser on this device only</b>. To sync between your phone and laptop, connect Firebase (see README.md), then import a backup from here.</>}
          </div>
          {cloud && <button className="btn-secondary !py-1.5" onClick={logout}><LogOut size={16} /> Sign out</button>}
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <span className="label">PIN lock on this device</span>
            <div className="flex gap-2">
              <button className="btn-secondary" onClick={() => setPinForm({ pin: '', confirm: '' })}>{pinSet ? 'Change PIN' : 'Set a PIN'}</button>
              {pinSet && <button className="btn-ghost" onClick={() => { setPin(null); notify('PIN removed'); }}>Remove</button>}
            </div>
          </div>
          <Field label="Lock / sign out after inactivity">
            <select className="input" value={s.autoLockMinutes} onChange={(e) => saveSettings({ autoLockMinutes: Number(e.target.value) })}>
              {[[1, '1 minute'], [5, '5 minutes'], [10, '10 minutes'], [30, '30 minutes'], [60, '1 hour'], [0, 'Never']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
        </div>
        {!pinSet && cloud && <p className="mt-2 text-xs muted">Without a PIN, you are signed out after the inactivity time.</p>}
      </Section>

      <Section title="General" icon={Smartphone}>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Theme">
            <select className="input" value={s.theme} onChange={(e) => saveSettings({ theme: e.target.value })}>
              <option value="system">Match device</option><option value="light">Light</option><option value="dark">Dark</option>
            </select>
          </Field>
          <Field label="Currency symbol"><input className="input" value={s.currency} maxLength={4} onChange={(e) => saveSettings({ currency: e.target.value })} /></Field>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <Field label="Opening balance" hint="What you had before your first record">
            <input className="input" inputMode="decimal" value={opening.amount} onChange={(e) => setOpening({ ...opening, amount: e.target.value.replace(/[^\d.-]/g, '') })} />
          </Field>
          <Field label="As of date"><input type="date" className="input" value={opening.date} onChange={(e) => setOpening({ ...opening, date: e.target.value })} /></Field>
          <div className="flex items-end"><button className="btn-secondary w-full" onClick={() => { saveSettings({ openingBalance: round2(opening.amount), openingDate: opening.date || null }); notify('Opening balance saved'); }}>Save balance</button></div>
        </div>
        <p className="mt-3 text-xs muted">Install on your phone: open this site in Chrome (Android) and tap “Add to Home screen”, or in Safari (iPhone) tap Share → “Add to Home Screen”.</p>
      </Section>

      <Section title="Categories" icon={Pencil} desc="Spending categories, and income sources">
        {['expense', 'income'].map((kind) => (
          <div key={kind} className="mb-4">
            <div className="label">{kind === 'expense' ? 'Spending' : 'Income sources'}</div>
            <div className="flex flex-wrap gap-1.5">
              {data.categories.filter((c) => c.kind === kind).map((c) => (
                <button key={c.id} onClick={() => setCatForm(c)} className={`chip border border-slate-200 dark:border-white/10 ${c.archived ? 'opacity-50 line-through' : ''}`}>
                  <Dot color={c.color} size={8} />{c.name}{c.group && <span className="muted">· {c.group}</span>}
                </button>
              ))}
              <button onClick={() => setCatForm({ kind })} className="chip border border-dashed border-slate-300 text-brand-600 dark:border-white/20 dark:text-brand-300"><Plus size={12} />Add</button>
            </div>
          </div>
        ))}
      </Section>

      <Section id="import" title="Import" icon={FileUp} desc="Bring in your monthly budget workbooks, a CSV, or a backup file">
        <ImportPanel />
      </Section>

      <Section title="Export & backup" icon={Download} desc="Keep a copy of your data outside the app">
        <div className="flex flex-wrap gap-2">
          <button className="btn-secondary" onClick={() => tryExport(() => exportWorkbook(data))}><FileSpreadsheet size={16} /> Excel (one sheet per month)</button>
          <button className="btn-secondary" onClick={() => tryExport(() => exportCSV(data))}><Download size={16} /> CSV</button>
          <button className="btn-secondary" onClick={() => tryExport(() => exportBackup(rawBackup()))}><Database size={16} /> Full backup (.json)</button>
        </div>
        <p className="mt-2 text-xs muted">For a PDF report, open Reports and use Print / PDF. Keep backups off GitHub. They contain your real money records.</p>
      </Section>

      <section className="card ring-red-200 dark:ring-red-500/30">
        <h2 className="font-bold text-red-700 dark:text-red-300">Delete all data</h2>
        <p className="mt-0.5 text-sm muted">Removes every transaction, budget, goal and bill{cloud ? ' from your account on all devices' : ' from this browser'}. Export a backup first.</p>
        <button className="btn-danger mt-3" onClick={() => setShowWipe(true)}><Trash2 size={16} /> Delete everything</button>
      </section>
      <p className="pb-4 text-center text-xs muted">Finance v1.0 · {data.transactions.length} transactions</p>

      {catForm && <CategoryForm cat={catForm.id ? catForm : { kind: catForm.kind }} onClose={() => setCatForm(null)} />}
      <Modal open={Boolean(pinForm)} onClose={() => setPinForm(null)} title={pinSet ? 'Change PIN' : 'Set a PIN'}
        footer={pinForm && <><button className="btn-secondary ml-auto" onClick={() => setPinForm(null)}>Cancel</button>
          <button className="btn-primary" disabled={!/^\d{4,8}$/.test(pinForm.pin) || pinForm.pin !== pinForm.confirm}
            onClick={async () => { await setPin(pinForm.pin); setPinForm(null); notify('PIN set on this device'); }}>Save PIN</button></>}>
        {pinForm && (
          <div className="space-y-3">
            <Field label="New PIN (4–8 digits)"><input className="input tracking-[.4em]" type="password" inputMode="numeric" autoComplete="new-password" maxLength={8} value={pinForm.pin} onChange={(e) => setPinForm({ ...pinForm, pin: e.target.value.replace(/\D/g, '') })} autoFocus /></Field>
            <Field label="Repeat PIN"><input className="input tracking-[.4em]" type="password" inputMode="numeric" autoComplete="new-password" maxLength={8} value={pinForm.confirm} onChange={(e) => setPinForm({ ...pinForm, confirm: e.target.value.replace(/\D/g, '') })} /></Field>
            <p className="text-xs muted">The PIN is stored on this device only, so set one on each phone or laptop you use.</p>
          </div>
        )}
      </Modal>
      <Modal open={showWipe} onClose={() => { setShowWipe(false); setWipe(''); }} title="Delete everything?"
        footer={<><button className="btn-secondary ml-auto" onClick={() => setShowWipe(false)}>Cancel</button>
          <button className="btn-danger" disabled={wipe !== 'DELETE'} onClick={async () => { await deleteEverything(); setShowWipe(false); setWipe(''); notify('All data deleted'); }}>Delete permanently</button></>}>
        <p className="mb-3 text-sm">This cannot be undone. Type <b>DELETE</b> to confirm.</p>
        <input className="input" value={wipe} onChange={(e) => setWipe(e.target.value)} />
      </Modal>
    </div>
  );
}
