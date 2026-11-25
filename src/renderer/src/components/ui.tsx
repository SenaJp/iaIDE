import clsx from 'clsx'
import { X } from 'lucide-react'
import { type AnchorHTMLAttributes, type ButtonHTMLAttributes, type ReactNode, useEffect } from 'react'
import type { LiveState } from '@shared/types'
import { call } from '../lib/api'

export function Button({
  variant = 'default',
  size = 'md',
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'default' | 'primary' | 'ghost' | 'danger'; size?: 'sm' | 'md' }): ReactNode {
  return (
    <button
      {...rest}
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-[5px] font-medium whitespace-nowrap transition-colors disabled:opacity-40 disabled:pointer-events-none',
        size === 'sm' ? 'h-6 px-2 text-xs' : 'h-7 px-2.5 text-[12.5px]',
        variant === 'default' && 'bg-raised text-ink hover:bg-line',
        variant === 'primary' && 'bg-ink text-ground hover:bg-ink/85',
        variant === 'ghost' && 'text-ink-muted hover:text-ink hover:bg-raised',
        variant === 'danger' && 'bg-err/15 text-err hover:bg-err/25',
        className
      )}
    />
  )
}

export function IconButton({ label, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }): ReactNode {
  return (
    <button
      {...rest}
      aria-label={label}
      title={label}
      className={clsx(
        'inline-flex size-6 shrink-0 items-center justify-center rounded-[4px] text-ink-muted hover:bg-raised hover:text-ink disabled:opacity-40',
        className
      )}
    />
  )
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  className
}: {
  tabs: { id: T; label: ReactNode }[]
  value: T
  onChange: (v: T) => void
  className?: string
}): ReactNode {
  return (
    <div role="tablist" className={clsx('flex items-end gap-4 border-b border-line px-3', className)}>
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={t.id === value}
          onClick={() => onChange(t.id)}
          className={clsx(
            '-mb-px border-b-2 pb-2 pt-2.5 text-[12.5px] font-medium',
            t.id === value ? 'border-ink text-ink' : 'border-transparent text-ink-muted hover:text-ink'
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }): ReactNode {
  return (
    <div className="flex h-full min-h-40 flex-col items-center justify-center gap-2 px-8 text-center">
      <p className="text-[13.5px] font-medium text-ink">{title}</p>
      {children && <div className="max-w-sm text-xs text-ink-muted">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function ErrorNote({ children }: { children: ReactNode }): ReactNode {
  return <div className="rounded-[4px] border border-err/30 bg-err/10 px-3 py-2 text-xs text-err selectable">{children}</div>
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }): ReactNode {
  return (
    <div className="min-w-0">
      <div className="text-2xs text-ink-faint">{label}</div>
      <div className="num truncate text-[15px] font-semibold leading-tight">{value}</div>
      {sub && <div className="num truncate text-2xs text-ink-muted">{sub}</div>}
    </div>
  )
}

export const STATE_LABEL: Record<LiveState, string> = {
  running: 'Rodando',
  waiting: 'Aguardando você',
  idle: 'Parado',
  exited: 'Encerrado'
}

export function stateColor(s: LiveState | null | undefined): string {
  return s === 'waiting' ? 'bg-wait' : s === 'running' ? 'bg-run' : s === 'idle' ? 'bg-ink-faint' : 'bg-line'
}

export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  width = 440
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
  width?: number
}): ReactNode {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-[12vh]" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-label={title}
        className="max-h-[76vh] overflow-hidden rounded-[8px] border border-line bg-panel shadow-2xl shadow-black/50"
        style={{ width }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
          <h2 className="text-[13.5px] font-semibold">{title}</h2>
          <IconButton label="Fechar" onClick={onClose}>
            <X size={14} />
          </IconButton>
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-4 py-2.5">{footer}</div>}
      </div>
    </div>
  )
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }): ReactNode {
  return (
    <label className="mb-3 block">
      <span className="mb-1 block text-xs text-ink-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-2xs text-ink-faint">{hint}</span>}
    </label>
  )
}

export const inputClass =
  'h-8 w-full rounded-[5px] border border-line bg-ground px-2.5 text-[13px] text-ink placeholder:text-ink-faint focus:border-focus focus:outline-none selectable'

export const TOKEN_SERIES = [
  { key: 'cacheRead', label: 'Cache lido', color: 'var(--color-tok-read)' },
  { key: 'cacheWrite', label: 'Cache escrito', color: 'var(--color-tok-write)' },
  { key: 'input', label: 'Entrada', color: 'var(--color-tok-input)' },
  { key: 'output', label: 'Saída', color: 'var(--color-tok-output)' }
] as const

type TokenMix = { input: number; output: number; cacheWrite: number; cacheRead: number }

/** Stacked bar showing the token mix; 2px gaps between segments, hover shows exact counts. */
export function TokenBar({ mix, height = 6 }: { mix: TokenMix; height?: number }): ReactNode {
  const total = mix.input + mix.output + mix.cacheWrite + mix.cacheRead
  if (!total) return <div className="w-full rounded-full bg-line-soft" style={{ height }} />
  return (
    <div className="flex w-full gap-[2px]" style={{ height }}>
      {TOKEN_SERIES.map((s) =>
        mix[s.key] > 0 ? (
          <span
            key={s.key}
            className="min-w-[2px] first:rounded-l-[3px] last:rounded-r-[3px]"
            style={{ width: `${(mix[s.key] / total) * 100}%`, background: s.color }}
            title={`${s.label}: ${mix[s.key].toLocaleString('pt-BR')} tokens`}
          />
        ) : null
      )}
    </div>
  )
}

export function TokenLegend({ mix, format }: { mix: TokenMix; format: (n: number) => string }): ReactNode {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-2xs text-ink-muted">
      {TOKEN_SERIES.map((s) => (
        <span key={s.key} className="flex items-center gap-1.5">
          <span className="size-2 rounded-[2px]" style={{ background: s.color }} />
          {s.label}
          <span className="num text-ink">{format(mix[s.key])}</span>
        </span>
      ))}
    </div>
  )
}

/** A link that opens in the system browser; a plain `<a>` would try to navigate the app window. */
export function ExternalLink({ href, children, node: _node, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { node?: unknown }): ReactNode {
  return (
    <a
      {...rest}
      href={href}
      className="text-run hover:underline"
      onClick={(e) => {
        e.preventDefault()
        if (href) void call('shell:openUrl', href)
      }}
    >
      {children}
    </a>
  )
}
