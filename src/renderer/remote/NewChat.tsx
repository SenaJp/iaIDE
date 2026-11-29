import { type ReactNode, useState } from 'react'
import { sortProjects } from '@shared/projects'
import type { Project, PtyInfo, Worktree } from '@shared/types'
import { api } from './conn'
import type { RemoteState } from './types'
import { Header, Row } from './ui'

/** Project, then one of its existing worktrees (the main checkout first): a new chat there, on the Mac and here. */
export function NewChat({ state, onBack, onOpened }: { state: RemoteState; onBack: () => void; onOpened: (pty: PtyInfo) => void }): ReactNode {
  const [project, setProject] = useState<Project | null>(null)
  const [error, setError] = useState<string | null>(null)
  const open = (cwd: string): void =>
    void api<PtyInfo>('/api/open', { method: 'POST', body: JSON.stringify({ mode: 'new', cwd }) }).then(onOpened, (e: Error) => setError(e.message))
  const worktrees: Worktree[] = project ? [...(state.worktrees[project.id] ?? [])].sort((a, b) => Number(b.isMain) - Number(a.isMain)) : []
  return (
    <div className="flex h-full flex-col">
      <Header
        title={project ? project.name : 'Novo chat'}
        back={project ? { label: 'Projetos', onClick: () => setProject(null) } : { label: 'Chats', onClick: onBack }}
      />
      <div className="safe-x safe-bottom min-h-0 flex-1 overflow-y-auto">
        {error && <p className="mt-3 text-err">{error}</p>}
        {!project &&
          sortProjects(state.projects).map((p) => (
            <Row key={p.id} onClick={() => setProject(p)}>
              <span className="text-[15px] text-ink">
                {p.emoji ? `${p.emoji} ` : ''}
                {p.name}
              </span>
            </Row>
          ))}
        {!project && state.projects.length === 0 && <p className="mt-6 text-center text-ink-muted">Nenhum projeto no Mac.</p>}
        {project && worktrees.length === 0 && (
          <Row onClick={() => open(project.repoPath)}>
            <span className="text-[15px] text-ink">Principal</span>
          </Row>
        )}
        {worktrees.map((w) => (
          <Row key={w.path} onClick={() => open(w.path)}>
            <span className="text-[15px] text-ink">{w.isMain ? 'Principal' : w.title || w.branch || w.path}</span>
            {w.branch && <span className="text-[13px] text-ink-faint">{w.branch}</span>}
          </Row>
        ))}
      </div>
    </div>
  )
}
