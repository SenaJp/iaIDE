import { describe, expect, it } from 'vitest'
import {
  PROJECT_COLORS,
  chatMenu,
  chatMenuFor,
  decisionMenu,
  newChatMenu,
  projectMenu,
  restartPlan,
  terminalMenu,
  terminalTabMenu,
  timelineMenu,
  worktreeContaining,
  worktreeMenu
} from '../src/shared/menus'
import type { MenuItem, Project } from '../src/shared/types'

/** Labels in order, separators as '—', submenu parents as 'Label ▸'. */
const labels = (items: MenuItem[]): string[] => items.map((i) => ('separator' in i ? '—' : i.submenu ? `${i.label} ▸` : i.label))
type Entry = Extract<MenuItem, { id: string }>
const find = (items: MenuItem[], id: string): Entry | undefined => {
  for (const i of items) {
    if ('separator' in i) continue
    if (i.id === id) return i
    const inner = i.submenu && find(i.submenu, id)
    if (inner) return inner
  }
  return undefined
}
const item = (items: MenuItem[], id: string): Entry => find(items, id) ?? (() => { throw new Error(`no item ${id}`) })()
const enabled = (items: MenuItem[], id: string): boolean => item(items, id).enabled ?? true

describe('terminal content menu', () => {
  it('terminal menu order', () => {
    expect(labels(terminalMenu({ hasSelection: true, exited: false }))).toEqual([
      'Copiar', 'Colar', 'Selecionar tudo', 'Limpar', '—', 'Interromper (Ctrl+C)', '—', 'Copiar caminho', 'Abrir pasta no Finder', '—', 'Fechar terminal'
    ])
  })

  it('copy needs a selection', () => {
    expect(enabled(terminalMenu({ hasSelection: false, exited: false }), 'copy')).toBe(false)
    expect(enabled(terminalMenu({ hasSelection: true, exited: false }), 'copy')).toBe(true)
    expect(enabled(terminalMenu({ hasSelection: false, exited: false }), 'paste')).toBe(true)
  })

  it('interrupt needs a live process', () => {
    expect(enabled(terminalMenu({ hasSelection: false, exited: true }), 'interrupt')).toBe(false)
    expect(enabled(terminalMenu({ hasSelection: false, exited: false }), 'interrupt')).toBe(true)
  })
})

describe('sidebar menus', () => {
  it('project menu items in order with Abrir em and Cor submenus', () => {
    const m = projectMenu({ color: null, pinned: false })
    expect(labels(m)).toEqual(['Novo chat', 'Nova demanda…', '—', 'Abrir em ▸', 'Copiar caminho', 'Cor ▸', 'Branch principal…', '—', 'Fixar no topo', '—', 'Remover do IAide…'])
    expect(labels(item(m, 'openIn').submenu!)).toEqual(['Finder', 'VS Code', 'Cursor'])
    expect(labels(item(m, 'color').submenu!)).toEqual([...PROJECT_COLORS.map((c) => c.name), '—', 'Sem cor'])
    expect(PROJECT_COLORS).toHaveLength(8)
  })

  it('project menu without collapse', () => {
    // The sidebar has no project lists to collapse: the menu keeps every other item, in the same order.
    for (const pinned of [false, true]) {
      const m = projectMenu({ color: null, pinned })
      expect(find(m, 'toggle')).toBeUndefined()
      expect(labels(m)).not.toContain('Recolher')
      expect(labels(m)).not.toContain('Expandir')
      expect(labels(m)).toEqual(['Novo chat', 'Nova demanda…', '—', 'Abrir em ▸', 'Copiar caminho', 'Cor ▸', 'Branch principal…', '—', pinned ? 'Desafixar' : 'Fixar no topo', '—', 'Remover do IAide…'])
    }
  })

  it('principal branch item right after Cor', () => {
    const m = projectMenu({ color: null, pinned: false })
    const at = m.findIndex((i) => 'id' in i && i.id === 'color')
    expect(m[at + 1]).toEqual({ id: 'principal', label: 'Branch principal…' })
  })

  it('project pin label', () => {
    expect(item(projectMenu({ color: null, pinned: false }), 'pin').label).toBe('Fixar no topo')
    expect(item(projectMenu({ color: null, pinned: true }), 'pin').label).toBe('Desafixar')
    expect(labels(projectMenu({ color: null, pinned: true })).slice(7, 10)).toEqual(['—', 'Desafixar', '—'])
  })

  it('project color is checked, or Sem cor when none', () => {
    const azul = projectMenu({ color: '#0090ff', pinned: false })
    const checked = (m: MenuItem[]): string[] => item(m, 'color').submenu!.filter((i) => !('separator' in i) && i.checked).map((i) => (i as { label: string }).label)
    expect(checked(azul)).toEqual(['Azul'])
    expect(checked(projectMenu({ color: null, pinned: false }))).toEqual(['Sem cor'])
    expect(checked(projectMenu({ color: '#123456', pinned: false }))).toEqual([])
  })

  it('new chat menu lists every project in sidebar order', () => {
    const proj = (id: string, name: string, pinnedAt: number | null = null): Project => ({ id, name, repoPath: `/r/${id}`, createdAt: 0, color: null, pinnedAt, emoji: null, principalBranch: null })
    const m = newChatMenu([proj('c', 'zeta'), proj('a', 'Alfa'), proj('p', 'Pinned', 5), proj('b', 'beta')])
    expect(m).toEqual([
      { id: 'project:p', label: 'Pinned' },
      { id: 'project:a', label: 'Alfa' },
      { id: 'project:b', label: 'beta' },
      { id: 'project:c', label: 'zeta' }
    ])
  })

  it('new chat menu without projects', () => {
    expect(newChatMenu([])).toEqual([{ id: 'none', label: 'Nenhum projeto', enabled: false }])
  })

  it('worktree menu items in order', () => {
    expect(labels(worktreeMenu({ isMain: false, hasBranch: true, terminals: 1 }))).toEqual([
      'Novo Claude', 'Novo shell', '—', 'Abrir em ▸', 'Copiar branch', 'Copiar caminho', '—', 'Fechar terminais', 'Apagar conversas…', 'Remover worktree…'
    ])
  })

  it('worktree menu enablement: branch, terminals, main worktree', () => {
    const all = worktreeMenu({ isMain: false, hasBranch: true, terminals: 2 })
    expect(['copyBranch', 'closeTerminals', 'removeWorktree'].map((id) => enabled(all, id))).toEqual([true, true, true])
    expect(enabled(worktreeMenu({ isMain: false, hasBranch: false, terminals: 2 }), 'copyBranch')).toBe(false)
    expect(enabled(worktreeMenu({ isMain: false, hasBranch: true, terminals: 0 }), 'closeTerminals')).toBe(false)
    expect(enabled(worktreeMenu({ isMain: false, hasBranch: true, terminals: 1 }), 'closeTerminals')).toBe(true)
    expect(enabled(worktreeMenu({ isMain: true, hasBranch: true, terminals: 2 }), 'removeWorktree')).toBe(false)
  })
})

describe('terminal tab menu', () => {
  const close = ['Fechar', 'Fechar os outros', '—', 'Fechar os da esquerda', 'Fechar os da direita', '—', 'Fechar todos']

  it('tab menu items: new, restart, clear, session items, close actions', () => {
    expect(labels(terminalTabMenu({ index: 0, count: 1, session: { pinned: false, indexed: true } }))).toEqual([
      'Novo Claude', 'Novo shell', '—', 'Reiniciar', 'Limpar', '—',
      'Copiar ID da sessão', 'Ver detalhes', 'Fixar no topo', 'Mostrar transcript no Finder', '—',
      ...close
    ])
    expect(item(terminalTabMenu({ index: 0, count: 1, session: { pinned: true, indexed: true } }), 'pin').label).toBe('Desafixar')
  })

  it('tab session items only on Claude tabs with a session', () => {
    expect(labels(terminalTabMenu({ index: 0, count: 1, session: null }))).toEqual(['Novo Claude', 'Novo shell', '—', 'Reiniciar', 'Limpar', '—', ...close])
  })

  it('restart plan keeps the kind of terminal and the conversation', () => {
    expect(restartPlan({ mode: 'shell', sessionId: null })).toEqual({ mode: 'shell' })
    expect(restartPlan({ mode: 'new', sessionId: 'abc' })).toEqual({ mode: 'resume', sessionId: 'abc' })
    expect(restartPlan({ mode: 'resume', sessionId: 'abc' })).toEqual({ mode: 'resume', sessionId: 'abc' })
    expect(restartPlan({ mode: 'new', sessionId: null })).toEqual({ mode: 'new' })
  })

  it('tab close enablement follows position and count', () => {
    const only = terminalTabMenu({ index: 0, count: 1, session: null })
    expect(['others', 'left', 'right'].map((id) => enabled(only, id))).toEqual([false, false, false])
    const middle = terminalTabMenu({ index: 1, count: 3, session: null })
    expect(['others', 'left', 'right'].map((id) => enabled(middle, id))).toEqual([true, true, true])
    const last = terminalTabMenu({ index: 2, count: 3, session: null })
    expect(['left', 'right'].map((id) => enabled(last, id))).toEqual([true, false])
  })
})

describe('list menus', () => {
  it('sidebar chat menu keeps its items', () => {
    expect(labels(chatMenu({ hasTab: true, indexed: true, pinned: false, canRename: true }))).toEqual([
      'Ir para a aba', 'Ver detalhes', '—', 'Fixar no topo', 'Renomear…', '—',
      'Copiar ID da sessão', 'Copiar comando para retomar', 'Mostrar transcript no Finder', '—', 'Fechar aba', 'Apagar conversa…'
    ])
    const old = chatMenu({ hasTab: false, indexed: false, pinned: true, canRename: true })
    expect(item(old, 'open').label).toBe('Retomar conversa')
    expect(item(old, 'pin').label).toBe('Desafixar')
    expect(['details', 'pin', 'rename', 'reveal', 'close', 'delete', 'copyId'].map((id) => enabled(old, id))).toEqual([false, false, false, false, false, false, true])
  })

  it('chat menu without rename for session rows and live cards', () => {
    const m = chatMenu({ hasTab: false, indexed: true, pinned: false, canRename: false })
    expect(labels(m)).not.toContain('Renomear…')
    const c = { hasTab: false, indexed: true, pinned: false }
    expect(labels(chatMenuFor(c, {}))).not.toContain('Renomear…')
    expect(labels(chatMenuFor(c, { onRename: () => {} }))).toContain('Renomear…')
    expect(labels(m)).toEqual([
      'Retomar conversa', 'Ver detalhes', '—', 'Fixar no topo', '—',
      'Copiar ID da sessão', 'Copiar comando para retomar', 'Mostrar transcript no Finder', '—', 'Fechar aba', 'Apagar conversa…'
    ])
  })

  it('chat actions target the deepest worktree containing the conversation', () => {
    const paths = ['/r/app', '/r/app/.claude/worktrees/feat', '/r/other']
    expect(worktreeContaining(paths, '/r/app/.claude/worktrees/feat')).toBe('/r/app/.claude/worktrees/feat')
    expect(worktreeContaining(paths, '/r/app/.claude/worktrees/feat/src')).toBe('/r/app/.claude/worktrees/feat')
    expect(worktreeContaining(paths, '/r/app/src')).toBe('/r/app')
    expect(worktreeContaining(paths, '/r/app-2')).toBe('/r/app-2')
  })

  it('decision menu by kind and context', () => {
    expect(labels(decisionMenu({ canOpen: true, kind: 'plan' }))).toEqual(['Abrir conversa', 'Copiar texto'])
    expect(labels(decisionMenu({ canOpen: false, kind: 'pr' }))).toEqual(['Copiar texto', 'Abrir link'])
    expect(labels(decisionMenu({ canOpen: true, kind: 'pinned' }))).toEqual(['Abrir conversa', 'Copiar texto', '—', 'Desafixar'])
  })

  it('timeline assistant menu', () => {
    expect(labels(timelineMenu({ kind: 'assistant', hasAgent: false }))).toEqual(['Copiar texto', 'Fixar como decisão'])
  })

  it('timeline other menu', () => {
    for (const kind of ['user', 'thinking', 'tool_result', 'system'] as const) {
      expect(labels(timelineMenu({ kind, hasAgent: false }))).toEqual(['Copiar texto'])
    }
    expect(labels(timelineMenu({ kind: 'tool_use', hasAgent: true }))).toEqual(['Copiar texto', 'Ver subagent'])
    expect(labels(timelineMenu({ kind: 'tool_use', hasAgent: false }))).toEqual(['Copiar texto'])
  })
})
