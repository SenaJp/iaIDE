// The project's principal branch and the sidebar rows built around it, kept pure so the rules are unit-tested.
import type { Worktree } from './types'

export interface PrincipalInfo {
  /** Effective principal: `chosen`, else `detected`; null when neither. */
  branch: string | null
  /** Branch the user picked for the project; null = automatic. */
  chosen: string | null
  /** `origin/HEAD` target, else `main`, else `master` (see `defaultBranchFrom`). */
  detected: string | null
  /** `branch` is a local branch (`refs/heads/<branch>`). */
  exists: boolean
}

/** A project's sidebar row: a worktree, or the principal branch when no folder has it checked out. */
export type SidebarRow = { kind: 'worktree'; wt: Worktree; principal: boolean } | { kind: 'missing'; branch: string; exists: boolean }

export function effectivePrincipal(chosen: string | null, detected: string | null): string | null {
  return chosen ?? detected
}

export function automaticLabel(detected: string | null): string {
  return `Automática (${detected ?? 'nenhuma encontrada'})`
}

/** The principal's row first (its worktree, or a `missing` row), then the root folder, then the rest in git order. */
export function principalRows(list: Worktree[], info: PrincipalInfo | null): SidebarRow[] {
  const branch = info?.branch ?? null
  const rows = (l: Worktree[]): SidebarRow[] => l.map((wt) => ({ kind: 'worktree', wt, principal: false }))
  if (branch === null) return rows(list)
  const top = list.find((w) => w.branch === branch)
  const rest = list.filter((w) => w !== top).sort((x, y) => Number(y.isMain) - Number(x.isMain))
  const first: SidebarRow = top ? { kind: 'worktree', wt: top, principal: true } : { kind: 'missing', branch, exists: info!.exists }
  return [first, ...rows(rest)]
}

/** Text of the confirmation before checking out the principal in the root folder; `current` null = detached HEAD. */
export function checkoutConfirm(current: string | null, principal: string, terminals: number): { message: string; detail: string } {
  return {
    message: `Trocar a pasta raiz de ${current ?? 'HEAD destacado'} para ${principal}?`,
    detail: terminals > 0 ? `${terminals} terminal(is) aberto(s) na pasta raiz vão continuar nela, já na ${principal}.` : ''
  }
}
