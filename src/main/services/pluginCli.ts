// Runs `claude plugin ...` with validated arguments and reads its `--json` output.
// `run` is injected: the app runs argv through the user's login shell (PATH), quoted with `shellQuote`.
import {
  SKM_ERR,
  isCliId,
  parseCliResult,
  parsePluginsAvailable,
  parsePluginsInstalled,
  type CliResult,
  type InstalledPlugin,
  type MarketItem
} from '@shared/skillsMarket'

export type CliRun = (cwd: string | null, argv: string[]) => Promise<{ code: number; stdout: string; stderr: string }>

export type PluginScope = InstalledPlugin['scope']

/** Single-quotes every argument for a POSIX shell (`'` becomes `'\''`). */
export function shellQuote(argv: string[]): string {
  return argv.map((a) => `'${a.replace(/'/g, `'\\''`)}'`).join(' ')
}

const LABEL = 'Plugins Claude'

export class PluginCli {
  constructor(private deps: { run: CliRun }) {}

  private checkId(id: string): void {
    if (!isCliId(id)) throw new Error(SKM_ERR.cliId(id))
  }

  /** cwd of a scoped command: the project for project/local scope, none for user scope. */
  private cwdFor(scope: PluginScope, cwd: string | null): string | null {
    if (scope === 'user') return null
    if (!cwd) throw new Error(SKM_ERR.noProject)
    return cwd
  }

  private async listJson(argv: string[]): Promise<unknown> {
    const { stdout, stderr } = await this.deps.run(null, argv)
    try {
      return JSON.parse(stdout)
    } catch {
      const r = parseCliResult(stdout, stderr)
      throw new Error(r.message === SKM_ERR.noCli ? SKM_ERR.noCli : SKM_ERR.load(LABEL, r.message))
    }
  }

  /** Every plugin of every known marketplace, plus what is installed. */
  async available(): Promise<{ items: MarketItem[]; installed: InstalledPlugin[] }> {
    const json = await this.listJson(['claude', 'plugin', 'list', '--available', '--json'])
    try {
      return { items: parsePluginsAvailable(json), installed: parsePluginsInstalled(json) }
    } catch (e) {
      throw new Error(SKM_ERR.load(LABEL, (e as Error).message))
    }
  }

  async installed(): Promise<InstalledPlugin[]> {
    const json = await this.listJson(['claude', 'plugin', 'list', '--json'])
    try {
      return parsePluginsInstalled(json)
    } catch (e) {
      throw new Error(SKM_ERR.load(LABEL, (e as Error).message))
    }
  }

  private async exec(cwd: string | null, argv: string[]): Promise<CliResult> {
    const { stdout, stderr } = await this.deps.run(cwd, argv)
    return parseCliResult(stdout, stderr)
  }

  /** `claude plugin install <id> --scope user|project --json`; `acceptSha` accepts a declared command. */
  async install(id: string, scope: 'user' | 'project', cwd: string | null, acceptSha?: string): Promise<CliResult> {
    this.checkId(id)
    if (acceptSha !== undefined) this.checkId(acceptSha)
    const argv = ['claude', 'plugin', 'install', id, '--scope', scope, '--json', ...(acceptSha ? ['--accept-command', acceptSha] : [])]
    return this.exec(this.cwdFor(scope, cwd), argv)
  }

  /**
   * Installs; when the plugin declares a command, shows it through `confirm` and only re-runs with
   * `--accept-command <sha256>` after a yes. A no installs nothing.
   */
  async installConfirmed(
    id: string,
    scope: 'user' | 'project',
    cwd: string | null,
    confirm: (command: string) => Promise<boolean>
  ): Promise<CliResult | { kind: 'cancelled' }> {
    const first = await this.install(id, scope, cwd)
    if (first.kind !== 'confirm') return first
    if (!(await confirm(first.command))) return { kind: 'cancelled' }
    return this.install(id, scope, cwd, first.sha256)
  }

  async update(id: string, scope: PluginScope, cwd: string | null): Promise<CliResult> {
    this.checkId(id)
    return this.exec(this.cwdFor(scope, cwd), ['claude', 'plugin', 'update', id, '--scope', scope, '--json'])
  }

  async uninstall(id: string, scope: PluginScope, cwd: string | null): Promise<CliResult> {
    this.checkId(id)
    return this.exec(this.cwdFor(scope, cwd), ['claude', 'plugin', 'uninstall', id, '--scope', scope, '--json'])
  }

  /** `claude plugin marketplace add <owner/repo | URL> --json`. */
  async addMarketplace(source: string): Promise<CliResult> {
    this.checkId(source)
    return this.exec(null, ['claude', 'plugin', 'marketplace', 'add', source, '--json'])
  }
}
