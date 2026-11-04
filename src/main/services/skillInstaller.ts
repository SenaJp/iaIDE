// Writes, replaces, removes and reads skill folders under a `skills/` dir (global or project).
// Every path is rebuilt here from a scope or a checked skills dir plus a name; the renderer never sends paths.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import {
  SKILL_LIMITS,
  SKILL_SOURCE_FILE,
  SKM_ERR,
  checkLimits,
  isRepoSlug,
  isSafeRelPath,
  isSkillName,
  techLeadsHash,
  type Hasher,
  type InstallScope,
  type SkillSourceMeta
} from '@shared/skillsMarket'

export const DOWNLOAD_TIMEOUT_MS = 20_000

/** A market item turned into files to download, as `MarketCatalog.resolve` returns it. */
export interface ResolvedSkill {
  /** Folder name under `skills/`. */
  name: string
  meta: Omit<SkillSourceMeta, 'installedAt'>
  /** Paths relative to the skill folder, with the URL each one downloads from and its size when the source lists it. */
  files: { path: string; url: string; size?: number }[]
  /** Tech Leads registry hash the downloaded files must match. */
  contentHash?: string
}

export interface InstalledSkill {
  name: string
  dir: string
  meta: SkillSourceMeta
}

export interface InstallerDeps {
  claudeHome: string
  /** Main repo path of a registered project, or null when unknown. */
  repoPathOf: (projectId: string) => string | null
  download: (url: string, signal: AbortSignal) => Promise<Uint8Array>
  /** Moves a path to the system Trash (shell.trashItem in the app). */
  trash: (p: string) => Promise<void>
  /** Per file; default 20 s. */
  timeoutMs?: number
  now?: () => Date
  /** fs.renameSync; injected so tests can make the swap fail. */
  rename?: (from: string, to: string) => void
}

const sha256 = (): Hasher => {
  const h = createHash('sha256')
  return { update: (d) => h.update(d), digest: () => h.digest('hex') }
}

/** A folder name read from disk: one plain segment, no hidden or dot names. */
function isEntryName(name: string): boolean {
  return typeof name === 'string' && name !== '' && !name.startsWith('.') && !/[/\\\0]/.test(name)
}

function isLink(p: string): boolean {
  try {
    return fs.lstatSync(p).isSymbolicLink()
  } catch {
    return false
  }
}

function isDir(p: string): boolean {
  try {
    return fs.statSync(p).isDirectory()
  } catch {
    return false
  }
}

/**
 * Body of a download, refused with "Skill grande demais" as soon as it passes `limit` bytes (1 MB, the per-file limit):
 * a declared Content-Length over it is refused unread, and a stream is cancelled at the first chunk past it.
 */
export async function readBodyLimited(
  res: { body: ReadableStream<Uint8Array> | null; headers?: { get(name: string): string | null } },
  limit: number = SKILL_LIMITS.fileBytes
): Promise<Uint8Array> {
  const declared = Number(res.headers?.get('content-length') ?? NaN)
  if (declared > limit) {
    await res.body?.cancel().catch(() => undefined)
    throw new Error(SKM_ERR.tooBig)
  }
  if (!res.body) return new Uint8Array()
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > limit) {
      await reader.cancel().catch(() => undefined)
      throw new Error(SKM_ERR.tooBig)
    }
    chunks.push(value)
  }
  const out = new Uint8Array(total)
  let at = 0
  for (const c of chunks) {
    out.set(c, at)
    at += c.byteLength
  }
  return out
}

export class SkillInstaller {
  constructor(private deps: InstallerDeps) {}

  /** `<claudeHome>/skills` or `<repoPath>/.claude/skills` of a registered project. */
  skillsDirFor(scope: InstallScope): string {
    if (scope?.kind === 'global') return path.join(this.deps.claudeHome, 'skills')
    if (scope?.kind === 'project') {
      const repo = typeof scope.projectId === 'string' ? this.deps.repoPathOf(scope.projectId) : null
      if (!repo || !isDir(repo)) throw new Error(SKM_ERR.noProject)
      return path.join(repo, '.claude', 'skills')
    }
    throw new Error(SKM_ERR.noProject)
  }

  /**
   * A dir this class may write to or remove from: `<claudeHome>/skills` or `<dir>/.claude/skills`, reached with no link.
   * Its real path must be `realpath(claudeHome)/skills` or `realpath(dir)/.claude/skills`.
   */
  private checkWritable(skillsDir: string): void {
    const isGlobal = path.resolve(skillsDir) === path.resolve(this.deps.claudeHome, 'skills')
    if (path.basename(skillsDir) !== 'skills' || (!isGlobal && path.basename(path.dirname(skillsDir)) !== '.claude')) throw new Error(SKM_ERR.unsafePath)
    const base = isGlobal ? this.deps.claudeHome : path.dirname(path.dirname(skillsDir))
    if ((isGlobal ? [skillsDir] : [path.dirname(skillsDir), skillsDir]).some(isLink)) throw new Error(SKM_ERR.symlink)
    if (fs.existsSync(skillsDir) && fs.realpathSync(skillsDir) !== path.join(fs.realpathSync(base), path.relative(base, skillsDir))) {
      throw new Error(SKM_ERR.symlink)
    }
  }

  /**
   * The folder of skill `name`, only directly inside a `skills/` dir and only when it holds SKILL.md.
   * `writable` (remove) also needs a dir `checkWritable` accepts and a folder that is not a link; reads also serve plugin skills.
   */
  private skillDir(skillsDir: string, name: string, writable = false): string {
    if (path.basename(skillsDir) !== 'skills') throw new Error(SKM_ERR.unsafePath)
    if (writable) this.checkWritable(skillsDir)
    if (!isEntryName(name)) throw new Error(SKM_ERR.name)
    const dir = path.join(skillsDir, name)
    if (writable && isLink(dir)) throw new Error(SKM_ERR.symlink)
    if (!isDir(dir) || !fs.existsSync(path.join(dir, 'SKILL.md'))) throw new Error(SKM_ERR.noSkillMd)
    return dir
  }

  private async fetchFile(file: { path: string; url: string }): Promise<Uint8Array> {
    const ctl = new AbortController()
    let timer: NodeJS.Timeout | undefined
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        ctl.abort()
        reject(new Error(SKM_ERR.timeout(file.path)))
      }, this.deps.timeoutMs ?? DOWNLOAD_TIMEOUT_MS)
    })
    try {
      return await Promise.race([this.deps.download(file.url, ctl.signal), timeout])
    } catch (e) {
      if (ctl.signal.aborted) throw new Error(SKM_ERR.timeout(file.path))
      throw e
    } finally {
      clearTimeout(timer)
    }
  }

  /**
   * Validates, downloads into a temp sibling, writes `.iaide-source.json` and renames into place.
   * With `replace`, the existing folder moves to a hidden sibling, the new one takes its place, and only then does the
   * old one go to the Trash. Any failure leaves `skillsDir` as it was.
   */
  async install(resolved: ResolvedSkill, skillsDir: string, opts: { replace: boolean }): Promise<InstalledSkill> {
    this.checkWritable(skillsDir)
    const { name, files } = resolved
    if (!isSkillName(name)) throw new Error(SKM_ERR.name)
    if (files.some((f) => !isSafeRelPath(f.path))) throw new Error(SKM_ERR.unsafePath)
    if (!files.some((f) => f.path === 'SKILL.md')) throw new Error(SKM_ERR.noSkillMd)
    // Sizes the source lists (GitHub tree) are checked before any download; unknown sizes are checked as they arrive.
    if (checkLimits(files.map((f) => ({ size: typeof f.size === 'number' ? f.size : 0 })))) throw new Error(SKM_ERR.tooBig)
    const dest = path.join(skillsDir, name)
    if (isLink(dest)) throw new Error(SKM_ERR.symlink)
    const exists = fs.existsSync(dest)
    if (exists && !opts.replace) throw new Error(SKM_ERR.exists(name))

    const downloaded: { path: string; bytes: Uint8Array }[] = []
    for (const f of files) {
      const bytes = await this.fetchFile(f)
      downloaded.push({ path: f.path, bytes })
      if (checkLimits(downloaded.map((d) => ({ size: d.bytes.byteLength })))) throw new Error(SKM_ERR.tooBig)
    }
    // A Tech Leads skill is only written when its registry hash is known and matches.
    if (resolved.meta.source === 'techleads' && !resolved.contentHash) throw new Error(SKM_ERR.hash)
    if (resolved.contentHash && techLeadsHash(downloaded, sha256) !== resolved.contentHash) throw new Error(SKM_ERR.hash)

    const meta: SkillSourceMeta = { ...resolved.meta, installedAt: (this.deps.now?.() ?? new Date()).toISOString() }
    const created = fs.mkdirSync(skillsDir, { recursive: true })
    const rename = this.deps.rename ?? fs.renameSync
    let tmp: string | null = null
    let backup: string | null = null
    let done = false
    try {
      tmp = fs.mkdtempSync(path.join(skillsDir, `.${name}.iaide-`))
      for (const d of downloaded) {
        const file = path.join(tmp, d.path)
        fs.mkdirSync(path.dirname(file), { recursive: true })
        fs.writeFileSync(file, d.bytes)
      }
      fs.writeFileSync(path.join(tmp, SKILL_SOURCE_FILE), JSON.stringify(meta, null, 2) + '\n')
      // Swap through a hidden sibling: the old folder goes to the Trash only once the new one is in place.
      if (exists) {
        backup = `${tmp}-old`
        rename(dest, backup)
      }
      try {
        rename(tmp, dest)
      } catch (e) {
        if (backup) rename(backup, dest)
        throw e
      }
      done = true
    } finally {
      if (!done) {
        if (tmp) fs.rmSync(tmp, { recursive: true, force: true })
        if (created) fs.rmSync(created, { recursive: true, force: true })
      }
    }
    if (backup) {
      try {
        await this.deps.trash(backup)
      } catch (e) {
        // The Trash refused the old folder: put it back.
        fs.rmSync(dest, { recursive: true, force: true })
        rename(backup, dest)
        throw e
      }
    }
    return { name, dir: dest, meta }
  }

  async remove(skillsDir: string, name: string): Promise<void> {
    await this.deps.trash(this.skillDir(skillsDir, name, true))
  }

  readSkillMd(skillsDir: string, name: string): string {
    return fs.readFileSync(path.join(this.skillDir(skillsDir, name), 'SKILL.md'), 'utf8')
  }

  /** Folders of `skillsDir` that hold a SKILL.md. */
  installedNames(skillsDir: string): Set<string> {
    let names: string[] = []
    try {
      names = fs.readdirSync(skillsDir)
    } catch {
      return new Set()
    }
    return new Set(names.filter((n) => isEntryName(n) && fs.existsSync(path.join(skillsDir, n, 'SKILL.md'))))
  }

  /** The `.iaide-source.json` of an installed skill, or null when absent or malformed. */
  sourceMeta(skillsDir: string, name: string): SkillSourceMeta | null {
    try {
      const m = JSON.parse(fs.readFileSync(path.join(this.skillDir(skillsDir, name), SKILL_SOURCE_FILE), 'utf8'))
      const ok =
        ['techleads', 'skillssh', 'github'].includes(m?.source) &&
        ['itemId', 'repo', 'path', 'version', 'installedAt'].every((k) => typeof m[k] === 'string') &&
        isRepoSlug(m.repo)
      return ok ? { source: m.source, itemId: m.itemId, repo: m.repo, path: m.path, version: m.version, installedAt: m.installedAt } : null
    } catch {
      return null
    }
  }
}
