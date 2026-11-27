import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import * as pty from 'node-pty'
import type { PtyInfo, PtySpawnRequest } from '@shared/types'

export function shellQuote(s: string): string {
  return `'${s.replace(/'/g, `'\\''`)}'`
}

/** Build the command line run inside the user's login shell; a new chat may start with a first prompt (a scheduled task). */
export function claudeCommand(req: Pick<PtySpawnRequest, 'mode' | 'prompt' | 'skipPermissions'>, sessionId: string, settingsFile: string | null): string | null {
  if (req.mode === 'shell') return null
  const settings = settingsFile ? ` --settings ${shellQuote(settingsFile)}` : ''
  const id = shellQuote(sessionId)
  if (req.mode === 'resume') return `claude --resume ${id}${settings}`
  const skip = req.skipPermissions ? ' --dangerously-skip-permissions' : ''
  // `--` so a prompt starting with "-" is never read as an option.
  const prompt = req.prompt ? ` -- ${shellQuote(req.prompt)}` : ''
  return `claude --session-id ${id}${settings}${skip}${prompt}`
}

// Markers a parent Claude Code session leaves in the environment. If iaIDE itself was launched from a
// claude session (e.g. `npm run dev` inside one), child claudes would inherit them and, among other
// things, stop saving transcripts. User configuration vars (CLAUDE_CODE_USE_BEDROCK, ...) are kept.
const INHERITED_SESSION_VARS = [
  'CLAUDECODE',
  'CLAUDE_PID',
  'CLAUDE_EFFORT',
  'AI_AGENT',
  'CLAUDE_CODE_ENTRYPOINT',
  'CLAUDE_CODE_EXECPATH',
  'CLAUDE_CODE_SSE_PORT'
]
const INHERITED_SESSION_PREFIXES = ['CLAUDE_CODE_SESSION', 'CLAUDE_CODE_CHILD', 'CLAUDE_CODE_MESSAGING']

export function cleanEnv(env: NodeJS.ProcessEnv): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(env)) {
    if (v === undefined) continue
    if (INHERITED_SESSION_VARS.includes(k) || INHERITED_SESSION_PREFIXES.some((p) => k.startsWith(p))) continue
    out[k] = v
  }
  return out
}

const UTF8 = /utf-?8/i

/** A UTF-8 locale for the pty: an app opened from Finder may have none, and zsh/readline then mangle "ç" and accents. */
export function withUtf8Locale(env: Record<string, string>): Record<string, string> {
  const effective = env.LC_ALL || env.LC_CTYPE || env.LANG
  if (effective && UTF8.test(effective)) return env
  const out = { ...env }
  for (const k of ['LC_ALL', 'LC_CTYPE'] as const) if (out[k] !== undefined && !UTF8.test(out[k])) delete out[k]
  if (!out.LANG || !UTF8.test(out.LANG)) out.LANG = 'en_US.UTF-8'
  return out
}

/** Make sure node-pty's helper is executable (prebuilds sometimes lose the bit; asar unpack too). */
export function ensureSpawnHelper(): void {
  try {
    const base = path.dirname(require.resolve('node-pty/package.json')).replace('app.asar', 'app.asar.unpacked')
    const helper = path.join(base, 'prebuilds', `${process.platform}-${process.arch}`, 'spawn-helper')
    if (fs.existsSync(helper) && !(fs.statSync(helper).mode & 0o111)) fs.chmodSync(helper, 0o755)
  } catch {
    /* best effort */
  }
}

interface Entry {
  info: PtyInfo
  proc: pty.IPty
}

export class PtyService {
  private ptys = new Map<string, Entry>()

  constructor(
    private settingsFile: () => string | null,
    private emit: {
      data: (ptyId: string, data: string) => void
      exit: (ptyId: string, exitCode: number, cwd: string) => void
    }
  ) {
    ensureSpawnHelper()
  }

  spawn(req: PtySpawnRequest): PtyInfo {
    if (!fs.existsSync(req.cwd)) throw new Error(`Diretório não existe: ${req.cwd}`)
    const ptyId = randomUUID()
    const sessionId = req.mode === 'new' ? randomUUID() : (req.sessionId ?? null)
    if (req.mode === 'resume' && !sessionId) throw new Error('sessionId obrigatório para retomar')
    const shell = process.env.SHELL || '/bin/zsh'
    const cmd = sessionId ? claudeCommand(req, sessionId, this.settingsFile()) : null
    // Login + interactive so PATH from the user's rc files (nvm, brew, ...) is available even when
    // the app was launched from Finder. After claude exits the tab falls back to a shell in the worktree.
    const args = cmd ? ['-l', '-i', '-c', `${cmd}; exec ${shellQuote(shell)} -l -i`] : ['-l', '-i']
    const proc = pty.spawn(shell, args, {
      name: 'xterm-256color',
      cols: Math.max(20, req.cols),
      rows: Math.max(5, req.rows),
      cwd: req.cwd,
      env: {
        ...withUtf8Locale(cleanEnv(process.env)),
        HOME: process.env.HOME ?? os.homedir(),
        TERM_PROGRAM: 'iaIDE',
        COLORTERM: 'truecolor',
        IAIDE_PTY_ID: ptyId
      }
    })
    const info: PtyInfo = {
      ptyId,
      cwd: req.cwd,
      mode: req.mode,
      sessionId,
      title: req.mode === 'shell' ? 'shell' : 'claude'
    }
    this.ptys.set(ptyId, { info, proc })
    proc.onData((d) => this.emit.data(ptyId, d))
    proc.onExit(({ exitCode }) => {
      this.ptys.delete(ptyId)
      this.emit.exit(ptyId, exitCode, req.cwd)
    })
    return info
  }

  write(ptyId: string, data: string): void {
    this.ptys.get(ptyId)?.proc.write(data)
  }

  resize(ptyId: string, cols: number, rows: number): void {
    const e = this.ptys.get(ptyId)
    if (e && cols > 0 && rows > 0) {
      try {
        e.proc.resize(cols, rows)
      } catch {
        /* process may have exited */
      }
    }
  }

  kill(ptyId: string): void {
    this.ptys.get(ptyId)?.proc.kill()
  }

  /** Kill every terminal running this claude session; resolves once they exited (or after a timeout). */
  killSession(sessionId: string, timeoutMs = 3000): Promise<void> {
    const entries = [...this.ptys.values()].filter((e) => e.info.sessionId === sessionId)
    const exited = entries.map((e) => new Promise<void>((resolve) => e.proc.onExit(() => resolve())))
    for (const e of entries) e.proc.kill()
    return Promise.race([Promise.all(exited).then(() => undefined), new Promise<void>((r) => setTimeout(r, timeoutMs))])
  }

  /** Track session switches (e.g. /clear) reported by hooks. */
  bindSession(ptyId: string, sessionId: string): boolean {
    const e = this.ptys.get(ptyId)
    if (!e || e.info.sessionId === sessionId) return false
    e.info.sessionId = sessionId
    return true
  }

  list(): PtyInfo[] {
    return [...this.ptys.values()].map((e) => e.info)
  }

  killAll(): void {
    for (const e of this.ptys.values()) e.proc.kill()
  }
}
