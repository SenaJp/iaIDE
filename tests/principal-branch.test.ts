import { describe, expect, it } from 'vitest'
import { automaticLabel, checkoutConfirm, effectivePrincipal, principalRows, type PrincipalInfo, type SidebarRow } from '../src/shared/principalBranch'
import type { Worktree } from '../src/shared/types'

const wt = (path: string, branch: string | null, isMain = false): Worktree => ({
  path,
  projectId: 'p',
  branch,
  head: 'abcd1234',
  title: branch ?? path,
  isMain,
  locked: false,
  createdAt: null,
  ephemeral: false
})

const info = (branch: string | null, exists = true): PrincipalInfo => ({ branch, chosen: branch, detected: null, exists })

/** Compact view of rows: `path*` marks the principal worktree, `?branch` a row without folder, `!branch` one not found. */
const view = (rows: SidebarRow[]): string[] =>
  rows.map((r) => (r.kind === 'worktree' ? `${r.wt.path}${r.principal ? '*' : ''}` : `${r.exists ? '?' : '!'}${r.branch}`))

const root = wt('/repo', 'fix/security', true)
const a = wt('/wt/a', 'feat/a')
const m = wt('/wt/m', 'master')
const b = wt('/wt/b', 'feat/b')

describe('effective principal', () => {
  it('prefers the chosen branch over the detected one', () => {
    expect(effectivePrincipal('master', 'staging')).toBe('master')
  })

  it('falls back to the detected branch without a choice', () => {
    expect(effectivePrincipal(null, 'staging')).toBe('staging')
  })

  it('is null when nothing is chosen or detected', () => {
    expect(effectivePrincipal(null, null)).toBeNull()
  })
})

describe('automatic label', () => {
  it('names the detected branch', () => {
    expect(automaticLabel('staging')).toBe('Automática (staging)')
  })

  it('says none was found', () => {
    expect(automaticLabel(null)).toBe('Automática (nenhuma encontrada)')
  })
})

describe('principalRows', () => {
  it('worktree on the principal first, the only one marked', () => {
    expect(view(principalRows([root, a, m, b], info('master')))).toEqual(['/wt/m*', '/repo', '/wt/a', '/wt/b'])
  })

  it('root on the principal stays first and marked', () => {
    const r = wt('/repo', 'master', true)
    expect(view(principalRows([r, a, b], info('master')))).toEqual(['/repo*', '/wt/a', '/wt/b'])
  })

  it('root on another branch has no badge', () => {
    const rows = principalRows([root, a, m], info('master'))
    const rootRow = rows.find((r) => r.kind === 'worktree' && r.wt.path === '/repo')
    expect(rootRow).toEqual({ kind: 'worktree', wt: root, principal: false })
  })

  it('row order: principal, root, then the rest in git order', () => {
    expect(view(principalRows([root, b, a, m], info('master')))).toEqual(['/wt/m*', '/repo', '/wt/b', '/wt/a'])
  })

  it('missing row for a principal without folder', () => {
    expect(principalRows([root, a], info('master'))).toEqual([
      { kind: 'missing', branch: 'master', exists: true },
      { kind: 'worktree', wt: root, principal: false },
      { kind: 'worktree', wt: a, principal: false }
    ])
  })

  it('missing row for a branch not found', () => {
    expect(principalRows([root, a], info('gone', false))).toEqual([
      { kind: 'missing', branch: 'gone', exists: false },
      { kind: 'worktree', wt: root, principal: false },
      { kind: 'worktree', wt: a, principal: false }
    ])
  })

  it('no principal: nothing marked, root first', () => {
    expect(view(principalRows([root, a, m], info(null)))).toEqual(['/repo', '/wt/a', '/wt/m'])
    expect(view(principalRows([root, a, m], null))).toEqual(['/repo', '/wt/a', '/wt/m'])
  })

  it('a detached worktree never matches the principal', () => {
    const d = wt('/wt/d', null)
    expect(view(principalRows([root, d], info('master')))).toEqual(['?master', '/repo', '/wt/d'])
  })

  it('an empty list with a principal shows only the missing row', () => {
    expect(view(principalRows([], info('master')))).toEqual(['?master'])
  })
})

describe('checkoutConfirm', () => {
  it('confirm text names both branches', () => {
    expect(checkoutConfirm('fix/security', 'master', 0)).toEqual({ message: 'Trocar a pasta raiz de fix/security para master?', detail: '' })
  })

  it('confirm text for a detached root', () => {
    expect(checkoutConfirm(null, 'master', 0).message).toBe('Trocar a pasta raiz de HEAD destacado para master?')
  })

  it('confirm text with terminals open in the root: one terminal', () => {
    expect(checkoutConfirm('feat/x', 'master', 1).detail).toBe('1 terminal(is) aberto(s) na pasta raiz vão continuar nela, já na master.')
  })

  it('confirm text with terminals open in the root', () => {
    expect(checkoutConfirm('feat/x', 'master', 2)).toEqual({
      message: 'Trocar a pasta raiz de feat/x para master?',
      detail: '2 terminal(is) aberto(s) na pasta raiz vão continuar nela, já na master.'
    })
  })
})
