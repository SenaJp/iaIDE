import fs from 'node:fs'
import path from 'node:path'
import { isEnvFileName, sortEnvNames } from '@shared/env'
import type { EnvFileContent, EnvFileInfo } from '@shared/types'

export const MAX_ENV_BYTES = 256 * 1024

export const ENV_ERR = {
  root: 'Pasta fora dos worktrees conhecidos',
  name: 'Nome de arquivo inválido: use .env ou .env.<nome>',
  missing: (n: string) => `${n} não existe mais`,
  exists: (n: string) => `${n} já existe`,
  big: 'O arquivo passa de 256 KB',
  changed: (n: string) => `${n} foi alterado fora do app. Recarregue antes de salvar.`,
  noMain: 'Este worktree não tem um principal para copiar',
  notFile: (n: string) => `${n} não é um arquivo`
}

export interface EnvDeps {
  /** True only for the exact root of a known worktree. */
  isRoot: (p: string) => boolean
  /** Root of the project's main worktree, or null when `root` is the main one (or unknown). */
  mainRoot: (root: string) => string | null
  /** Which of `names` git tracks under `root`. */
  tracked: (root: string, names: string[]) => Promise<Set<string>>
}

/** Read and write the `.env*` files at worktree roots. Every path is rebuilt here from a checked root and name. */
export class EnvFiles {
  constructor(private deps: EnvDeps) {}

  private file(root: string, name: string): string {
    if (!this.deps.isRoot(root)) throw new Error(ENV_ERR.root)
    if (!isEnvFileName(name)) throw new Error(ENV_ERR.name)
    return path.join(root, name)
  }

  private names(root: string): string[] {
    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(root, { withFileTypes: true })
    } catch {
      return []
    }
    const names = entries.filter((e) => isEnvFileName(e.name) && (e.isFile() || (e.isSymbolicLink() && isFile(path.join(root, e.name))))).map((e) => e.name)
    return sortEnvNames(names)
  }

  async list(root: string): Promise<EnvFileInfo[]> {
    if (!this.deps.isRoot(root)) throw new Error(ENV_ERR.root)
    const names = this.names(root)
    const tracked = names.length ? await this.deps.tracked(root, names).catch(() => new Set<string>()) : new Set<string>()
    return names.map((name) => ({ name, size: fs.statSync(path.join(root, name)).size, tracked: tracked.has(name) }))
  }

  read(root: string, name: string): EnvFileContent {
    const f = this.file(root, name)
    const st = statOrNull(f)
    if (!st) throw new Error(ENV_ERR.missing(name))
    if (!st.isFile()) throw new Error(ENV_ERR.notFile(name))
    if (st.size > MAX_ENV_BYTES) throw new Error(ENV_ERR.big)
    return { text: fs.readFileSync(f, 'utf8'), mtimeMs: st.mtimeMs }
  }

  write(root: string, name: string, text: string, expectedMtimeMs: number | null): EnvFileContent {
    const f = this.file(root, name)
    if (Buffer.byteLength(text) > MAX_ENV_BYTES) throw new Error(ENV_ERR.big)
    const st = statOrNull(f)
    if (expectedMtimeMs === null) {
      if (st) throw new Error(ENV_ERR.exists(name))
      fs.writeFileSync(f, text, { mode: 0o600, flag: 'wx' })
    } else {
      if (!st) throw new Error(ENV_ERR.missing(name))
      if (!st.isFile()) throw new Error(ENV_ERR.notFile(name))
      if (st.mtimeMs !== expectedMtimeMs) throw new Error(ENV_ERR.changed(name))
      if (fs.lstatSync(f).isSymbolicLink()) {
        // A linked .env (often shared between worktrees) is written through, keeping the link.
        fs.writeFileSync(f, text)
      } else {
        const tmp = path.join(root, `.${name}.iaide-${process.pid}.tmp`)
        fs.writeFileSync(tmp, text)
        // Set explicitly: the mode passed to writeFileSync goes through the umask.
        fs.chmodSync(tmp, st.mode & 0o7777)
        fs.renameSync(tmp, f)
      }
    }
    return { text, mtimeMs: fs.statSync(f).mtimeMs }
  }

  copyable(root: string): string[] {
    if (!this.deps.isRoot(root)) throw new Error(ENV_ERR.root)
    const main = this.deps.mainRoot(root)
    if (!main) return []
    const have = new Set(this.names(root))
    return this.names(main).filter((n) => !have.has(n))
  }

  copyFromMain(root: string, name: string): void {
    const dest = this.file(root, name)
    const main = this.deps.mainRoot(root)
    if (!main) throw new Error(ENV_ERR.noMain)
    const src = this.file(main, name)
    if (!isFile(src)) throw new Error(ENV_ERR.missing(name))
    if (statOrNull(dest)) throw new Error(ENV_ERR.exists(name))
    fs.copyFileSync(src, dest, fs.constants.COPYFILE_EXCL)
  }
}

function statOrNull(f: string): fs.Stats | null {
  try {
    return fs.statSync(f)
  } catch {
    return null
  }
}

function isFile(f: string): boolean {
  return statOrNull(f)?.isFile() ?? false
}
