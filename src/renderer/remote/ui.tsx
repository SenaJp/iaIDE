import type { ReactNode } from 'react'
import type { LiveLabel } from '@shared/waitReason'

export function Header({ title, back, right }: { title: string; back?: { label: string; onClick: () => void }; right?: ReactNode }): ReactNode {
  return (
    <header className="safe-x safe-top shrink-0 border-b border-line bg-panel pb-2">
      <div className="flex min-h-9 items-center gap-2">
        {back && (
          <button className="-ml-1 shrink-0 px-1 py-1 text-[15px] text-focus" onClick={back.onClick}>
            ‹ {back.label}
          </button>
        )}
        <h1 className="min-w-0 flex-1 truncate text-[16px] font-semibold">{title}</h1>
        {right}
      </div>
    </header>
  )
}

const TONE: Record<LiveLabel['tone'], string> = { wait: 'text-wait', run: 'text-run', idle: 'text-ink-faint' }
const DOT: Record<LiveLabel['tone'], string> = { wait: 'bg-wait', run: 'bg-run', idle: 'bg-ink-faint' }

export function Status({ status }: { status: LiveLabel | null }): ReactNode {
  if (!status) return null
  return (
    <span className={`flex min-w-0 items-center gap-1.5 text-[13px] ${TONE[status.tone]}`}>
      <span className={`size-2 shrink-0 rounded-full ${DOT[status.tone]}`} />
      <span className="truncate">{status.text}</span>
    </span>
  )
}

export function Row({ onClick, children }: { onClick: () => void; children: ReactNode }): ReactNode {
  return (
    <button className="flex w-full flex-col items-start gap-0.5 border-b border-line-soft px-1 py-3 text-left active:bg-raised" onClick={onClick}>
      {children}
    </button>
  )
}

export function SmallButton({ onClick, children }: { onClick: () => void; children: ReactNode }): ReactNode {
  return (
    <button className="shrink-0 rounded-[8px] bg-raised px-3 py-1.5 text-[14px] text-ink active:bg-line" onClick={onClick}>
      {children}
    </button>
  )
}

const two = (n: number): string => String(n).padStart(2, '0')
export const when = (ms: number): string => {
  const d = new Date(ms)
  return `${two(d.getDate())}/${two(d.getMonth() + 1)} ${two(d.getHours())}:${two(d.getMinutes())}`
}
export const folderName = (p: string): string => p.split('/').filter(Boolean).pop() ?? p
