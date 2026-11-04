// The Marketplace and Skills tab flows behind the IPC handlers: which dirs a request may touch, the confirmations,
// and which catalog item gets installed. Lookups, dialogs and notifications are injected; index.ts only wires them.
// A worktree's path is its id (Worktree.path), accepted only when it equals a registered worktree; every dir to write
// or remove is rebuilt here from that record or from a project id: `<worktree>/.claude/skills` or `<claudeHome>/skills`.
import fs from 'node:fs'
import path from 'node:path'
import { SKM_ERR, SKM_MSG, isSkillName, type InstallScope, type MarketItem, type SkillSourceMeta } from '@shared/skillsMarket'
import type { SkillInfo, SkillUpdateInfo } from '@shared/types'
import type { ResolvedSkill, SkillInstaller } from './skillInstaller'
import type { MarketCatalog } from './skillsMarket'

type Changed = { scope: 'global' | 'project'; root: string }

export interface SkillsServiceDeps {
  claudeHome: string
  /** The registered worktree containing `root` (WorktreeService.locate), or null. */
  worktree: (root: string) => { path: string; projectId: string } | null
  /** A registered project, or null. */
  project: (id: string) => { name: string; repoPath: string } | null
  installer: SkillInstaller
  catalog: Pick<MarketCatalog, 'lookup' | 'resolve' | 'remoteVersion'>
  /** Native dialog; true = confirmed. */
  confirm: (message: string, detail: string, confirmLabel: string) => Promise<boolean>
  /** Skills Claude Code loads in a worktree (readClaudeConfig). */
  readSkills: (root: string) => SkillInfo[]
  /** Pushes `skills:changed`. */
  changed: (ev: Changed) => void
}

export class SkillsService {
  constructor(private deps: SkillsServiceDeps) {}

  /** Skills dir of an install target, how messages name it, and the root `skills:changed` reports. */
  private target(scope: InstallScope): { dir: string; dest: string; root: string } {
    const dir = this.deps.installer.skillsDirFor(scope)
    if (scope.kind === 'global') return { dir, dest: 'global', root: this.deps.claudeHome }
    const p = this.deps.project(scope.projectId)
    if (!p) throw new Error(SKM_ERR.noProject)
    return { dir, dest: p.name, root: p.repoPath }
  }

  /** `root` itself when it is a registered worktree's path; anything else is refused before touching the disk. */
  private knownRoot(root: string): string {
    if (typeof root !== 'string' || this.deps.worktree(root)?.path !== root) throw new Error(SKM_ERR.unknownWorktree)
    return root
  }

  /** Skills dir of a removable skill seen from a worktree: global, or the worktree's own `.claude/skills`. */
  private ownSkillsDir(root: string, scope: 'user' | 'project'): { dir: string; dest: string; changed: Changed } {
    const wt = this.knownRoot(root)
    if (scope === 'user') return { dir: path.join(this.deps.claudeHome, 'skills'), dest: 'global', changed: { scope: 'global', root: this.deps.claudeHome } }
    if (scope === 'project') {
      const w = this.deps.worktree(wt)
      const name = (w && this.deps.project(w.projectId)?.name) || path.basename(wt)
      return { dir: path.join(wt, '.claude', 'skills'), dest: name, changed: { scope: 'project', root: wt } }
    }
    throw new Error(SKM_ERR.unsafePath)
  }

  /** Installs the catalog item with the renderer's `id`; asks first when the destination already has it. Null = cancelled. */
  async install(item: Pick<MarketItem, 'id'>, scope: InstallScope): Promise<{ name: string; dest: string } | null> {
    const { dir, dest, root } = this.target(scope)
    const found = typeof item?.id === 'string' ? await this.deps.catalog.lookup(item.id) : null
    if (!found || found.kind !== 'skill') throw new Error(SKM_ERR.noSkillMd)
    if (!isSkillName(found.name)) throw new Error(SKM_ERR.name)
    const exists = fs.existsSync(path.join(dir, found.name))
    if (exists && !(await this.deps.confirm(SKM_MSG.replaceConfirm(found.name, dest), '', 'Substituir'))) return null
    const done = await this.deps.installer.install(await this.deps.catalog.resolve(found), dir, { replace: exists })
    this.deps.changed({ scope: scope.kind, root })
    return { name: done.name, dest }
  }

  list(root: string): SkillInfo[] {
    return this.deps.readSkills(this.knownRoot(root))
  }

  read(root: string, scope: SkillInfo['scope'], name: string): string {
    const skill = this.deps.readSkills(this.knownRoot(root)).find((s) => s.scope === scope && s.name === name)
    if (!skill) throw new Error(SKM_ERR.noSkillMd)
    const dir = path.dirname(skill.path)
    return this.deps.installer.readSkillMd(path.dirname(dir), path.basename(dir))
  }

  /** Asks "Mover <nome> para a Lixeira?"; false = cancelled. */
  async remove(root: string, scope: 'user' | 'project', name: string): Promise<boolean> {
    const { dir, changed } = this.ownSkillsDir(root, scope)
    if (!this.deps.installer.installedNames(dir).has(name)) throw new Error(SKM_ERR.noSkillMd)
    if (!(await this.deps.confirm(SKM_MSG.removeConfirm(name), 'A pasta vai para a Lixeira do sistema (dá para restaurar de lá).', 'Mover para a Lixeira'))) return false
    await this.deps.installer.remove(dir, name)
    this.deps.changed(changed)
    return true
  }

  async updates(root: string): Promise<SkillUpdateInfo[]> {
    const skills = this.deps.readSkills(this.knownRoot(root))
    const out = await Promise.all(
      skills.map(async (s): Promise<SkillUpdateInfo | null> => {
        if (s.scope === 'plugin') return null
        const meta = this.deps.installer.sourceMeta(this.ownSkillsDir(root, s.scope).dir, s.name)
        return meta ? { scope: s.scope, name: s.name, meta, remote: await this.deps.catalog.remoteVersion(meta) } : null
      })
    )
    return out.filter((u) => u !== null)
  }

  /** Downloads the current version over the installed one; asks first. False = cancelled. */
  async update(root: string, scope: 'user' | 'project', name: string): Promise<boolean> {
    const { dir, dest, changed } = this.ownSkillsDir(root, scope)
    const meta = this.deps.installer.sourceMeta(dir, name)
    if (!meta) throw new Error('Skill sem .iaide-source.json')
    if (!(await this.deps.confirm(SKM_MSG.replaceConfirm(name, dest), '', 'Atualizar'))) return false
    await this.deps.installer.install(await this.resolveInstalled(meta, name), dir, { replace: true })
    this.deps.changed(changed)
    return true
  }

  /** The current remote files of an installed skill, recorded under its original source. */
  private async resolveInstalled(meta: SkillSourceMeta, name: string): Promise<ResolvedSkill> {
    const id = meta.source === 'techleads' ? meta.itemId : `github:${meta.repo}:${meta.path}`
    const item = await this.deps.catalog.lookup(id)
    if (!item) throw new Error(SKM_ERR.noSkillMd)
    const resolved = await this.deps.catalog.resolve(item)
    return { ...resolved, name, meta: { ...resolved.meta, source: meta.source, itemId: meta.itemId } }
  }
}
