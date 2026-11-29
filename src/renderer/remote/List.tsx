import type { ReactNode } from 'react'
import { EMPTY_TABS, groupTabs } from '@shared/remote'
import type { RemoteState } from './types'
import { Header, Row, SmallButton, Status } from './ui'

/** Chats open on the Mac, by project, with the same live status as its sidebar. */
export function List({ state, onOpen, onResume, onNew }: { state: RemoteState; onOpen: (ptyId: string) => void; onResume: () => void; onNew: () => void }): ReactNode {
  const groups = groupTabs(state.ptys, state.projects, state.worktrees, state.live)
  return (
    <div className="flex h-full flex-col">
      <Header
        title="Chats no Mac"
        right={
          <div className="flex gap-2">
            <SmallButton onClick={onResume}>Retomar</SmallButton>
            <SmallButton onClick={onNew}>Novo chat</SmallButton>
          </div>
        }
      />
      <div className="safe-x safe-bottom min-h-0 flex-1 overflow-y-auto">
        {groups.length === 0 && <p className="mt-6 text-center text-ink-muted">{EMPTY_TABS}</p>}
        {groups.map((g) => (
          <section key={g.project} className="mt-4">
            <h2 className="mb-1 text-[12px] font-medium tracking-wide text-ink-faint uppercase">{g.project}</h2>
            {g.tabs.map((t) => (
              <Row key={t.ptyId} onClick={() => onOpen(t.ptyId)}>
                <span className="w-full truncate text-[15px] text-ink">{t.title}</span>
                <Status status={t.status} />
              </Row>
            ))}
          </section>
        ))}
      </div>
    </div>
  )
}
