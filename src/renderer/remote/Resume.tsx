import { type ReactNode, useEffect, useState } from 'react'
import type { PtyInfo, SessionSummary } from '@shared/types'
import { api } from './conn'
import { Header, Row, folderName, when } from './ui'

/** The 20 most recent chats not open on the Mac; tapping one resumes it there and opens it here. */
export function Resume({ onBack, onOpened }: { onBack: () => void; onOpened: (pty: PtyInfo) => void }): ReactNode {
  const [list, setList] = useState<SessionSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    api<SessionSummary[]>('/api/recent').then(setList, (e: Error) => setError(e.message))
  }, [])
  const resume = (s: SessionSummary): void =>
    void api<PtyInfo>('/api/open', { method: 'POST', body: JSON.stringify({ mode: 'resume', sessionId: s.id }) }).then(onOpened, (e: Error) => setError(e.message))
  return (
    <div className="flex h-full flex-col">
      <Header title="Retomar" back={{ label: 'Chats', onClick: onBack }} />
      <div className="safe-x safe-bottom min-h-0 flex-1 overflow-y-auto">
        {error && <p className="mt-3 text-err">{error}</p>}
        {list?.length === 0 && <p className="mt-6 text-center text-ink-muted">Nenhum chat recente para retomar.</p>}
        {list?.map((s) => (
          <Row key={s.id} onClick={() => resume(s)}>
            <span className="w-full truncate text-[15px] text-ink">{s.title}</span>
            <span className="text-[13px] text-ink-faint">
              {folderName(s.cwd)} · {when(s.lastAt)}
            </span>
          </Row>
        ))}
      </div>
    </div>
  )
}
