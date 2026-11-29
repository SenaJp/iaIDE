import { GitBranch, GitBranchPlus, MoreHorizontal, Pin, Plus } from 'lucide-react'
import { type CSSProperties, type ReactNode, useState } from 'react'
import { plateColors } from '@shared/projectBadge'
import { type ProjectStats, statsLine } from '@shared/projectView'
import { themeById } from '@shared/themes'
import type { Project } from '@shared/types'
import { homePath } from '../../lib/format'
import { useStore } from '../../store'
import { NewDemandDialog } from '../sidebar/NewDemandDialog'
import { PrincipalBranchDialog } from '../sidebar/PrincipalBranchDialog'
import { newProjectChat, openProjectMenu } from './projectActions'

/** A button on the plate: the plate's own ink over a translucent wash, not the panel surface. */
const ON_PLATE =
  'no-drag inline-flex h-7 items-center gap-1.5 rounded-[5px] px-2.5 text-[12.5px] font-medium transition-colors duration-150 bg-black/10 hover:bg-black/20'

/** The project's plate grown into the page header: name, principal branch, path, counts and the project's actions. */
export function ProjectHeader({ project, stats }: { project: Project; stats: ProjectStats | null }): ReactNode {
  const theme = themeById(useStore((s) => s.prefs.theme))
  const principal = useStore((s) => s.principals[project.id]?.branch ?? null)
  const plate = plateColors(project.color, theme.ui, theme.kind)
  const [dialog, setDialog] = useState<'demand' | 'principal' | null>(null)
  const dialogs = {
    onNewDemand: () => setDialog('demand'),
    onPrincipal: () => setDialog('principal')
  }

  return (
    <>
      <header
        className="header-inset drag shrink-0 border-b px-6 pt-3 pb-4"
        style={
          {
            background: `linear-gradient(180deg, ${plate.top}, ${plate.bottom})`,
            borderColor: plate.edge,
            boxShadow: `inset 0 -1px 0 ${plate.highlight}`,
            color: plate.text
          } as CSSProperties
        }
        onContextMenu={(e) => {
          e.preventDefault()
          void openProjectMenu(project, dialogs)
        }}
      >
        <div className="flex min-h-[30px] items-center justify-end gap-1.5">
          <button className={ON_PLATE} onClick={() => setDialog('demand')} title="Nova demanda: branch e worktree próprias">
            <GitBranchPlus size={13} /> Nova demanda
          </button>
          <button
            className="no-drag inline-flex h-7 items-center gap-1.5 rounded-[5px] bg-ink px-2.5 text-[12.5px] font-medium text-ground transition-colors duration-150 hover:bg-ink/85"
            onClick={() => newProjectChat(project)}
          >
            <Plus size={14} /> Novo chat
          </button>
          <button className={`${ON_PLATE} px-1.5`} aria-label="Mais ações" title="Mais ações" onClick={() => void openProjectMenu(project, dialogs)}>
            <MoreHorizontal size={15} />
          </button>
        </div>
        <div className="no-drag mt-1 flex min-w-0 items-center gap-2.5">
          {project.emoji && <span className="text-[24px] leading-none">{project.emoji}</span>}
          <h1 className="min-w-0 truncate font-cond text-[26px] leading-[1.15] font-semibold tracking-[0.005em]">{project.name}</h1>
          {project.pinnedAt !== null && <Pin size={13} className="shrink-0" style={{ color: plate.textMuted }} aria-label="Fixado" />}
        </div>
        <div className="no-drag mt-1.5 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-xs" style={{ color: plate.textMuted }}>
          {principal && (
            <span className="flex shrink-0 items-center gap-1 font-mono text-[11.5px]" title="Branch principal">
              <GitBranch size={12} /> {principal}
            </span>
          )}
          <span className="min-w-0 truncate font-mono text-[11.5px] selectable" title={project.repoPath}>
            {homePath(project.repoPath)}
          </span>
          {stats && <span className="num shrink-0">{statsLine(stats)}</span>}
        </div>
      </header>
      {/* Outside the header: its drag region and plate ink must not reach the dialogs. */}
      {dialog === 'demand' && <NewDemandDialog project={project} onClose={() => setDialog(null)} />}
      {dialog === 'principal' && <PrincipalBranchDialog project={project} onClose={() => setDialog(null)} />}
    </>
  )
}
