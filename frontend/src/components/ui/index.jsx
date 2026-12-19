import clsx from 'clsx'
import { Loader2 } from 'lucide-react'

const base = 'inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg px-3.5 text-[14px] font-medium transition-[background-color,border-color,opacity,transform] duration-150 ease-out active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40'
const variants = {
  // Off-white primary with a soft top highlight; the accent stays reserved for state.
  primary: 'bg-fg text-bg shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] hover:bg-white',
  secondary: 'border border-line-strong bg-raised text-fg hover:bg-[#2a2a2d]',
  ghost: 'text-fg2 hover:bg-raised hover:text-fg',
  danger: 'border border-line-strong text-neg hover:bg-neg/10',
}

export function Button({ variant = 'primary', loading, className, children, ...props }) {
  return (
    <button className={clsx(base, variants[variant], className)} disabled={loading || props.disabled} {...props}>
      {loading && <Loader2 className="size-4 animate-spin" strokeWidth={1.5} aria-hidden />}
      {children}
    </button>
  )
}

export const Card = ({ className, ...p }) => <div className={clsx('rounded-2xl border border-line bg-card', className)} {...p} />

export const CardHeader = ({ title, description, action }) => (
  <div className="flex items-start justify-between gap-4 px-5 pt-5">
    <div>
      <h2 className="text-[15px] font-medium text-fg">{title}</h2>
      {description && <p className="mt-1 text-[13px] text-fg2">{description}</p>}
    </div>
    {action}
  </div>
)

export const PageHeader = ({ title, description, action }) => (
  <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
    <div>
      <h1 className="text-[28px] font-normal leading-[1.15] text-fg">{title}</h1>
      {description && <p className="mt-1 max-w-xl text-[14px] text-fg2">{description}</p>}
    </div>
    {action}
  </header>
)

export function Field({ label, hint, error, children, htmlFor }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-[13px] font-medium text-fg">{label}</label>
      {children}
      {hint && !error && <p className="text-[12px] leading-4 text-fg3">{hint}</p>}
      {error && <p role="alert" className="text-[12px] leading-4 text-neg">{error}</p>}
    </div>
  )
}

const inputCls = 'h-9 w-full rounded-lg border border-line-strong bg-raised px-3 text-[14px] text-fg placeholder:text-fg3 transition-colors duration-150 hover:border-fg3/60 focus:border-accent focus:outline-none'
export const Input = ({ className, ...p }) => <input className={clsx(inputCls, className)} {...p} />
export const Select = ({ className, children, ...p }) => <select className={clsx(inputCls, 'pr-8', className)} {...p}>{children}</select>

export function Switch({ checked, onChange, label, description }) {
  return (
    <div className="flex items-start justify-between gap-6">
      <div>
        <p className="text-[14px] font-medium text-fg">{label}</p>
        {description && <p className="text-[13px] text-fg2">{description}</p>}
      </div>
      <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
        className={clsx('relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors duration-150', checked ? 'bg-accent' : 'bg-raised ring-1 ring-inset ring-line-strong')}>
        <span className={clsx('absolute top-0.5 size-4 rounded-full transition-[left,background-color] duration-150', checked ? 'left-[18px] bg-bg' : 'left-0.5 bg-fg2')} />
      </button>
    </div>
  )
}

// Priority is text with a status dot, not a coloured pill: quieter, and the colour means something.
const dots = { P0: 'bg-neg', P1: 'bg-accent', P2: 'bg-fg2', P3: 'bg-fg3/60', P4: 'bg-fg3/30' }
export const Priority = ({ value }) => (
  <span className="inline-flex items-center gap-1.5 font-mono text-[12px] text-fg2">
    <span className={clsx('size-1.5 rounded-full', dots[value] || 'bg-fg3/40')} />{value || '—'}
  </span>
)

export const Tag = ({ children, tone }) => (
  <span className={clsx('inline-flex items-center gap-1 rounded-md border border-line px-1.5 py-0.5 text-[12px] leading-4', tone === 'pos' ? 'text-pos' : tone === 'accent' ? 'text-accent' : tone === 'neg' ? 'text-neg' : 'text-fg2')}>{children}</span>
)

export const Skeleton = ({ className }) => <div className={clsx('animate-pulse rounded-lg bg-raised', className)} />

export const Empty = ({ icon: Icon, title, children }) => (
  <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
    {Icon && <Icon className="mb-1 size-5 text-fg3" strokeWidth={1.5} aria-hidden />}
    <p className="text-[14px] font-medium text-fg">{title}</p>
    {children && <p className="max-w-sm text-[13px] text-fg2">{children}</p>}
  </div>
)

export const ErrorState = ({ error, onRetry }) => (
  <div role="alert" className="flex items-center justify-between gap-4 rounded-xl border border-neg/30 bg-neg/5 px-4 py-3 text-[13px] text-neg">
    <span>{error}</span>
    {onRetry && <button onClick={onRetry} className="font-medium underline underline-offset-2">Retry</button>}
  </div>
)

export const Kbd = ({ children }) => <kbd className="rounded-[4px] border border-line-strong bg-raised px-1 font-mono text-[11px] text-fg2">{children}</kbd>
