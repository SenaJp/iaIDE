// Context-menu contents, kept pure so what each menu offers (and when) is unit-tested.
// Components show these with `menu:popup` and dispatch on the returned id.
import { sortProjects } from './projects'
import type { DecisionKind, MenuItem, Project, PtyMode, TimelineKind } from './types'

const SEP: MenuItem = { separator: true }

// Radix step-9 hues: saturated enough to tell apart at 8px, legible on both light and dark themes.
export const PROJECT_COLORS: { hex: string; name: string }[] = [
  { hex: '#e5484d', name: 'Vermelho' },
  { hex: '#f76b15', name: 'Laranja' },
  { hex: '#ffc53d', name: 'Amarelo' },
  { hex: '#46a758', name: 'Verde' },
  { hex: '#12a594', name: 'Verde-água' },
  { hex: '#0090ff', name: 'Azul' },
  { hex: '#6e56cf', name: 'Roxo' },
  { hex: '#d6409f', name: 'Rosa' }
]

/** "Abrir em ▸" submenu; ids are `open:finder|vscode|cursor`. */
export const OPEN_IN: MenuItem = {
  id: 'openIn',
  label: 'Abrir em',
  submenu: [
    { id: 'open:finder', label: 'Finder' },
    { id: 'open:vscode', label: 'VS Code' },
    { id: 'open:cursor', label: 'Cursor' }
  ]
}

export function terminalMenu(o: { hasSelection: boolean; exited: boolean }): MenuItem[] {
  return [
    { id: 'copy', label: 'Copiar', enabled: o.hasSelection },
    { id: 'paste', label: 'Colar' },
    { id: 'selectAll', label: 'Selecionar tudo' },
    { id: 'clear', label: 'Limpar' },
    SEP,
    { id: 'interrupt', label: 'Interromper (Ctrl+C)', enabled: !o.exited },
    SEP,
    { id: 'copyPath', label: 'Copiar caminho' },
    { id: 'finder', label: 'Abrir pasta no Finder' },
    SEP,
    { id: 'close', label: 'Fechar terminal' }
  ]
}

/** "Novo chat em um projeto": one item per project in sidebar order; ids are `project:<id>`. */
export function newChatMenu(projects: Project[]): MenuItem[] {
  if (projects.length === 0) return [{ id: 'none', label: 'Nenhum projeto', enabled: false }]
  return sortProjects(projects).map((p) => ({ id: `project:${p.id}`, label: p.name }))
}

/** Color ids are `color:<hex>` and `color:none`. */
export function projectMenu(o: { expanded: boolean; color: string | null; pinned: boolean }): MenuItem[] {
  return [
    { id: 'newChat', label: 'Novo chat' },
    { id: 'newDemand', label: 'Nova demanda…' },
    SEP,
    OPEN_IN,
    { id: 'copyPath', label: 'Copiar caminho' },
    {
      id: 'color',
      label: 'Cor',
      submenu: [
        ...PROJECT_COLORS.map((c) => ({ id: `color:${c.hex}`, label: c.name, checked: o.color === c.hex })),
        SEP,
        { id: 'color:none', label: 'Sem cor', checked: o.color === null }
      ]
    },
    { id: 'principal', label: 'Branch principal…' },
    SEP,
    { id: 'pin', label: o.pinned ? 'Desafixar' : 'Fixar no topo' },
    { id: 'toggle', label: o.expanded ? 'Recolher' : 'Expandir' },
    SEP,
    { id: 'remove', label: 'Remover do IAide…' }
  ]
}

export function worktreeMenu(o: { isMain: boolean; hasBranch: boolean; terminals: number }): MenuItem[] {
  return [
    { id: 'newClaude', label: 'Novo Claude' },
    { id: 'newShell', label: 'Novo shell' },
    SEP,
    OPEN_IN,
    { id: 'copyBranch', label: 'Copiar branch', enabled: o.hasBranch },
    { id: 'copyPath', label: 'Copiar caminho' },
    SEP,
    { id: 'closeTerminals', label: 'Fechar terminais', enabled: o.terminals > 0 },
    { id: 'deleteChats', label: 'Apagar conversas…' },
    { id: 'removeWorktree', label: 'Remover worktree…', enabled: !o.isMain }
  ]
}

/** `session` = the tab is a Claude with a session id (null for shells and fresh Claudes). */
export function terminalTabMenu(o: { index: number; count: number; session: { pinned: boolean; indexed: boolean } | null }): MenuItem[] {
  const session: MenuItem[] = o.session
    ? [
        { id: 'copyId', label: 'Copiar ID da sessão' },
        { id: 'details', label: 'Ver detalhes', enabled: o.session.indexed },
        { id: 'pin', label: o.session.pinned ? 'Desafixar' : 'Fixar no topo', enabled: o.session.indexed },
        { id: 'reveal', label: 'Mostrar transcript no Finder', enabled: o.session.indexed },
        SEP
      ]
    : []
  return [
    { id: 'newClaude', label: 'Novo Claude' },
    { id: 'newShell', label: 'Novo shell' },
    SEP,
    { id: 'restart', label: 'Reiniciar' },
    { id: 'clear', label: 'Limpar' },
    SEP,
    ...session,
    { id: 'this', label: 'Fechar' },
    { id: 'others', label: 'Fechar os outros', enabled: o.count > 1 },
    SEP,
    { id: 'left', label: 'Fechar os da esquerda', enabled: o.index > 0 },
    { id: 'right', label: 'Fechar os da direita', enabled: o.index < o.count - 1 },
    SEP,
    { id: 'all', label: 'Fechar todos' }
  ]
}

/** What "Reiniciar" opens in place of a terminal. */
export function restartPlan(t: { mode: PtyMode; sessionId: string | null }): { mode: PtyMode; sessionId?: string } {
  if (t.mode === 'shell') return { mode: 'shell' }
  return t.sessionId ? { mode: 'resume', sessionId: t.sessionId } : { mode: 'new' }
}

/** A conversation, wherever it is listed. `canRename` only where an inline editor exists (the sidebar). */
export function chatMenu(o: { hasTab: boolean; indexed: boolean; pinned: boolean; canRename: boolean }): MenuItem[] {
  return [
    { id: 'open', label: o.hasTab ? 'Ir para a aba' : 'Retomar conversa' },
    { id: 'details', label: 'Ver detalhes', enabled: o.indexed },
    SEP,
    { id: 'pin', label: o.pinned ? 'Desafixar' : 'Fixar no topo', enabled: o.indexed },
    ...(o.canRename ? [{ id: 'rename', label: 'Renomear…', enabled: o.indexed }] : []),
    SEP,
    { id: 'copyId', label: 'Copiar ID da sessão' },
    { id: 'copyResume', label: 'Copiar comando para retomar' },
    { id: 'reveal', label: 'Mostrar transcript no Finder', enabled: o.indexed },
    SEP,
    { id: 'close', label: 'Fechar aba', enabled: o.hasTab },
    { id: 'delete', label: 'Apagar conversa…', enabled: o.indexed }
  ]
}

/** The conversation menu for a list: "Renomear…" only when the list can edit the title inline. */
export function chatMenuFor(c: { hasTab: boolean; indexed: boolean; pinned: boolean }, opts: { onRename?: () => void }): MenuItem[] {
  return chatMenu({ ...c, canRename: !!opts.onRename })
}

/** The deepest worktree containing `cwd` (worktrees can be nested inside the main checkout), or `cwd` itself. */
export function worktreeContaining(paths: string[], cwd: string): string {
  let best: string | null = null
  for (const p of paths) if ((cwd === p || cwd.startsWith(p + '/')) && (!best || p.length > best.length)) best = p
  return best ?? cwd
}

export function decisionMenu(o: { canOpen: boolean; kind: DecisionKind }): MenuItem[] {
  return [
    ...(o.canOpen ? [{ id: 'open', label: 'Abrir conversa' }] : []),
    { id: 'copy', label: 'Copiar texto' },
    ...(o.kind === 'pr' ? [{ id: 'link', label: 'Abrir link' }] : []),
    ...(o.kind === 'pinned' ? [SEP, { id: 'unpin', label: 'Desafixar' }] : [])
  ]
}

export function timelineMenu(o: { kind: TimelineKind; hasAgent: boolean }): MenuItem[] {
  if (o.kind === 'assistant') return [{ id: 'copy', label: 'Copiar texto' }, { id: 'pinDecision', label: 'Fixar como decisão' }]
  return [{ id: 'copy', label: 'Copiar texto' }, ...(o.hasAgent ? [{ id: 'agent', label: 'Ver subagent' }] : [])]
}
