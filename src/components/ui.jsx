import { useEffect } from 'react';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';
import { addMonths, currentMonth, monthLabel, money } from '../lib/format';

export function Modal({ open, onClose, title, children, footer, wide }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className={`relative flex max-h-[92vh] w-full flex-col rounded-t-3xl bg-white shadow-xl dark:bg-[#17201d] sm:rounded-3xl ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'}`}>
        <div className="flex items-center justify-between px-5 pb-2 pt-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <button className="btn-ghost -mr-2" onClick={onClose} aria-label="Close"><X size={20} /></button>
        </div>
        <div className="overflow-y-auto px-5 pb-4">{children}</div>
        {footer && <div className="flex gap-2 border-t border-slate-100 px-5 py-3 pb-safe dark:border-white/10">{footer}</div>}
      </div>
    </div>
  );
}

export function MonthPicker({ month, onChange, max = currentMonth() }) {
  return (
    <div className="inline-flex items-center rounded-xl bg-white ring-1 ring-slate-900/5 dark:bg-white/5 dark:ring-white/10">
      <button className="btn-ghost" onClick={() => onChange(addMonths(month, -1))} aria-label="Previous month"><ChevronLeft size={18} /></button>
      <span className="min-w-32 text-center text-sm font-semibold">{monthLabel(month)}</span>
      <button className="btn-ghost" onClick={() => onChange(addMonths(month, 1))} disabled={max && month >= max} aria-label="Next month"><ChevronRight size={18} /></button>
    </div>
  );
}

export function ProgressBar({ value, color, status }) {
  const v = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 100));
  const bg = status === 'over' ? '#dc2626' : status === 'warn' ? '#f59e0b' : color || 'var(--color-brand-500)';
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
      <div className="h-full rounded-full transition-all" style={{ width: `${v}%`, background: bg }} />
    </div>
  );
}

export function Stat({ label, value, tone, sub, icon: Icon }) {
  const tones = { pos: 'text-emerald-600 dark:text-emerald-400', neg: 'text-red-600 dark:text-red-400' };
  return (
    <div className="card !p-4">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide muted">
        {Icon && <Icon size={14} />}{label}
      </div>
      <div className={`mt-1 whitespace-nowrap text-lg font-bold tabular sm:text-xl xl:text-2xl ${tones[tone] || ''}`}>{typeof value === 'number' ? money(value) : value}</div>
      {sub && <div className="mt-0.5 text-xs muted">{sub}</div>}
    </div>
  );
}

export function Empty({ icon: Icon, title, children, action }) {
  return (
    <div className="flex flex-col items-center px-4 py-10 text-center">
      {Icon && <div className="mb-3 rounded-2xl bg-brand-50 p-3 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300"><Icon size={26} /></div>}
      <div className="font-semibold">{title}</div>
      {children && <p className="mt-1 max-w-sm text-sm muted">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Field({ label, children, hint }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs muted">{hint}</span>}
    </label>
  );
}

export function Dot({ color, size = 10 }) {
  return <span className="inline-block shrink-0 rounded-full" style={{ width: size, height: size, background: color }} />;
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm muted">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2 no-print">{children}</div>}
    </div>
  );
}

export function Segmented({ value, onChange, options }) {
  return (
    <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-white/10">
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)}
          className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${value === o.value ? 'bg-white shadow-sm dark:bg-white/20' : 'muted'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
