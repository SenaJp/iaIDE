import { projectMenu } from '@shared/menus'
import { quickChatPath } from '@shared/projects'
import type { Project } from '@shared/types'
import { call, copyText } from '../../lib/api'
import { useStore } from '../../store'
import { reloadProjects } from '../sidebar/Sidebar'
import { setProjectColor } from '../sidebar/ProjectAppearance'
import { pinProject, pinTarget } from '../sidebar/projectPin'
import { openTerminal } from '../terminal/actions'

// What a project plate (sidebar) and the project view header do: same actions, same menu.

/** No dialog, branch or worktree: Claude in the repository as it is; the chat takes its title from the first message. */
export function newProjectChat(project: Project): void {
  openTerminal(quickChatPath(project, useStore.getState().worktrees[project.id]), 'new').catch((e) => console.error('[projects] novo chat', e))
}

export function setProjectPinned(project: Project, pinned: boolean): void {
  void pinProject(project.id, pinned, {
    getProjects: () => useStore.getState().projects,
    setProjects: (l) => useStore.getState().setProjects(l),
    save: (id, p) => call('projects:setPinned', id, p),
    reload: reloadProjects,
    now: Date.now
  })
}

/** The project's context menu; the dialogs it opens belong to the caller. */
export async function openProjectMenu(project: Project, dialogs: { onNewDemand: () => void; onPrincipal: () => void }): Promise<void> {
  const choice = await call('menu:popup', projectMenu({ color: project.color, pinned: project.pinnedAt !== null }))
  if (!choice) return
  if (choice === 'newChat') newProjectChat(project)
  else if (choice === 'newDemand') dialogs.onNewDemand()
  else if (choice === 'principal') dialogs.onPrincipal()
  else if (choice.startsWith('open:')) await call('shell:open', project.repoPath, choice.slice(5) as 'finder' | 'vscode' | 'cursor')
  else if (choice === 'copyPath') await copyText(project.repoPath)
  else if (choice.startsWith('color:')) setProjectColor(project, choice === 'color:none' ? null : choice.slice(6), reloadProjects)
  else if (choice === 'pin') setProjectPinned(project, pinTarget(project))
  else if (choice === 'remove') {
    const ok = await call(
      'dialog:confirm',
      `Remover “${project.name}” do IAide?`,
      'O repositório, as worktrees e as conversas continuam no disco; o projeto só sai da lista.',
      'Remover'
    )
    if (ok) await call('projects:remove', project.id).then(reloadProjects)
  }
}
