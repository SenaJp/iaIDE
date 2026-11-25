import clsx from 'clsx'
import { ClipboardCheck, GitCommitHorizontal, GitPullRequest, MessageCircleQuestion, Pin, X } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import Markdown from 'react-markdown'
import { decisionMenu } from '@shared/menus'
import type { Decision, DecisionKind } from '@shared/types'
import { Empty, ErrorNote, ExternalLink, IconButton } from '../../components/ui'
import { call, copyText, useQuery } from '../../lib/api'
import { basename, dateTime } from '../../lib/format'

const KIND: Record<DecisionKind, { label: string; icon: ReactNode }> = {
  plan: { label: 'Plano', icon: <ClipboardCheck size={14} /> },
  question: { label: 'Pergunta', icon: <MessageCircleQuestion size={14} /> },
  commit: { label: 'Commit', icon: <GitCommitHorizontal size={14} /> },
  pr: { label: 'Pull request', icon: <GitPullRequest size={14} /> },
  pinned: { label: 'Fixada', icon: <Pin size={14} /> }
}

const STATUS: Record<string, { label: string; cls: string }> = {
  approved: { label: 'aprovado', cls: 'text-ok' },
  answered: { label: 'respondida', cls: 'text-ok' },
  rejected: { label: 'recusado', cls: 'text-err' },
  pending: { label: 'pendente', cls: 'text-wait' },
  opened: { label: 'aberto', cls: 'text-run' },
  done: { label: 'feito', cls: 'text-ink-muted' }
}

export function DecisionsPanel({
  filter,
  showCwd,
  onOpenSession
}: {
  filter: { sessionId?: string; projectId?: string; worktreePath?: string }
  showCwd?: boolean
  onOpenSession?: (id: string) => void
}): ReactNode {
  const [kinds, setKinds] = useState<Set<DecisionKind>>(new Set())
  const q = useQuery(() => call('decisions:list', filter), [filter.sessionId, filter.projectId, filter.worktreePath], { refreshOn: 'index' })
  const list = (q.data ?? []).filter((d) => !kinds.size || kinds.has(d.kind))

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap gap-1 px-4 pt-3 pb-2">
        {(Object.keys(KIND) as DecisionKind[]).map((k) => {
          const on = kinds.has(k)
          const count = (q.data ?? []).filter((d) => d.kind === k).length
          return (
            <button
              key={k}
              aria-pressed={on}
              onClick={() => {
                const n = new Set(kinds)
                if (on) n.delete(k)
                else n.add(k)
                setKinds(n)
              }}
              className={clsx(
                'flex h-6 items-center gap-1.5 rounded-[4px] border px-2 text-xs',
                on ? 'border-ink/40 bg-raised text-ink' : 'border-line text-ink-muted hover:text-ink'
              )}
            >
              {KIND[k].icon}
              {KIND[k].label}
              <span className="num text-ink-faint">{count}</span>
            </button>
          )
        })}
      </div>
      {q.error && (
        <div className="px-4">
          <ErrorNote>{q.error}</ErrorNote>
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {q.data && !list.length && (
          <Empty title="Nenhuma decisão registrada ainda">
            Planos aprovados, perguntas respondidas, commits e PRs aparecem aqui conforme o Claude trabalha. Fixe qualquer mensagem da timeline para
            guardá-la também.
          </Empty>
        )}
        {list.map((d) => (
          <DecisionRow key={d.id} d={d} showCwd={showCwd} onOpenSession={onOpenSession} onChanged={q.reload} />
        ))}
      </div>
    </div>
  )
}

function DecisionRow({
  d,
  showCwd,
  onOpenSession,
  onChanged
}: {
  d: Decision
  showCwd?: boolean
  onOpenSession?: (id: string) => void
  onChanged: () => void
}): ReactNode {
  const [open, setOpen] = useState(false)
  const st = d.status ? STATUS[d.status] : null
  async function menu(): Promise<void> {
    const choice = await call('menu:popup', decisionMenu({ canOpen: !!onOpenSession, kind: d.kind }))
    if (choice === 'open') onOpenSession?.(d.sessionId)
    else if (choice === 'copy') await copyText(d.body)
    else if (choice === 'link') await call('shell:openUrl', d.body)
    else if (choice === 'unpin') await call('decisions:unpin', d.id).then(onChanged)
  }
  return (
    <article
      className="border-b border-line-soft px-2 py-2.5"
      onContextMenu={(e) => {
        e.preventDefault()
        void menu()
      }}
    >
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 text-ink-muted" title={KIND[d.kind].label}>
          {KIND[d.kind].icon}
        </span>
        <div className="min-w-0 flex-1">
          <button className="block w-full text-left text-[13px] leading-snug font-medium hover:underline" onClick={() => setOpen(!open)}>
            {d.title}
          </button>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-2xs text-ink-faint">
            <span className="num">{dateTime(d.ts)}</span>
            {st && <span className={st.cls}>{st.label}</span>}
            {showCwd && d.cwd && <span className="font-mono">{basename(d.cwd)}</span>}
            {onOpenSession && (
              <button className="hover:text-ink" onClick={() => onOpenSession(d.sessionId)}>
                Abrir conversa
              </button>
            )}
          </div>
        </div>
        {d.kind === 'pinned' && (
          <IconButton label="Desafixar" onClick={() => call('decisions:unpin', d.id).then(onChanged)}>
            <X size={12} />
          </IconButton>
        )}
      </div>
      {open && (
        <div className="markdown selectable mt-2 ml-6 max-h-96 overflow-y-auto rounded-[5px] bg-ground p-3 text-xs leading-relaxed text-ink/90">
          {d.kind === 'pr' ? (
            <button className="text-run hover:underline" onClick={() => call('shell:openUrl', d.body)}>
              {d.body}
            </button>
          ) : (
            <Markdown components={{ a: ExternalLink }}>{d.body}</Markdown>
          )}
        </div>
      )}
    </article>
  )
}
