// Skills marketplace: types, validation and display rules shared by main and renderer. Pure: no node imports.

export type MarketSource = 'plugins' | 'techleads' | 'skillssh' | 'github'

export interface MarketItem {
  /** Stable per source: 'techleads:<name>', 'skillssh:<owner/repo>/<skillId>', 'github:<owner/repo>:<dir>', 'plugins:<pluginId>'. */
  id: string
  source: MarketSource
  kind: 'skill' | 'plugin'
  name: string
  description: string
  category?: string
  /** Source repo or marketplace. */
  author?: string
  installs?: number
  ref: {
    repo?: string
    /** Folder of the skill inside the repo ('' = repo root). */
    path?: string
    /** File paths relative to the skill folder. */
    files?: string[]
    /** Byte size of each of `files`, same order (GitHub tree listings). */
    sizes?: number[]
    contentHash?: string
    pluginId?: string
    /** skills.sh skill id, resolved to a folder of `repo` at install time. */
    skillId?: string
    /** GitHub commit the listing was read at; raw downloads are pinned to it. */
    commit?: string
    /** GitHub tree sha of the skill folder. */
    version?: string
    /** `name` from the SKILL.md frontmatter (GitHub listings). */
    skillName?: string
  }
}

/** Contents of `<skill>/.iaide-source.json`. */
export interface SkillSourceMeta {
  source: Exclude<MarketSource, 'plugins'>
  itemId: string
  repo: string
  path: string
  /** contentHash (techleads) or git tree sha of the skill folder (github / skills.sh). */
  version: string
  installedAt: string
}

export type InstallScope = { kind: 'global' } | { kind: 'project'; projectId: string }

export const MARKET_TABS: { source: MarketSource; label: string }[] = [
  { source: 'plugins', label: 'Plugins Claude' },
  { source: 'techleads', label: 'Tech Leads' },
  { source: 'skillssh', label: 'skills.sh' },
  { source: 'github', label: 'GitHub' }
]

export const SKILL_LIMITS = { files: 200, fileBytes: 1024 * 1024, totalBytes: 5 * 1024 * 1024 }

export const SKILL_SOURCE_FILE = '.iaide-source.json'

export const SKM_ERR = {
  load: (source: string, reason: string) => `Não foi possível carregar ${source}: ${reason}`,
  rateLimit: 'Limite da API do GitHub atingido. Tente mais tarde ou rode `gh auth login`.',
  timeout: (file: string) => `Tempo esgotado ao baixar ${file}`,
  noSkillMd: 'A pasta não contém SKILL.md',
  name: 'Nome de skill inválido',
  unsafePath: 'Caminho inseguro na skill',
  symlink: 'Link simbólico no caminho da skill',
  tooBig: 'Skill grande demais',
  hash: 'Conteúdo não confere com o registry',
  noProject: 'Projeto não encontrado',
  noCli: 'Claude Code CLI não encontrado',
  repoFormat: 'Use o formato owner/repo',
  noSkills: (repo: string) => `Nenhuma skill encontrada em ${repo}`,
  unknownWorktree: 'Worktree desconhecida',
  // Not user-facing in the spec: guards behind a confirmation the UI always asks first.
  exists: (name: string) => `${name} já está instalada`,
  cliId: (id: string) => `Id inválido: ${id}`
}

export const SKM_MSG = {
  available: 'Disponível nas próximas sessões do Claude',
  typeMore: 'Digite ao menos 2 caracteres para buscar',
  installing: 'Instalando…',
  noSkill: 'Nenhuma skill',
  updateAvailable: 'Atualização disponível',
  worktreeNote: 'aparece neste worktree depois do commit/merge',
  removeConfirm: (name: string) => `Mover ${name} para a Lixeira?`,
  replaceConfirm: (name: string, dest: string) => `Substituir ${name} em ${dest}? A versão atual vai para a Lixeira.`,
  pluginPart: (plugin: string) => `Parte do plugin ${plugin}`
}

const SKILL_NAME_RE = /^[a-z0-9][a-z0-9._-]*$/
const SLUG_PART_RE = /^[A-Za-z0-9_.-]+$/
const CLI_ID_RE = /^[A-Za-z0-9._@/:+-]+$/

export function isSkillName(name: string): boolean {
  return typeof name === 'string' && name.length <= 64 && SKILL_NAME_RE.test(name)
}

/** A file path inside a skill: relative, no `..`, no backslash or NUL. */
export function isSafeRelPath(p: string): boolean {
  if (typeof p !== 'string' || p === '') return false
  if (p.startsWith('/') || p.startsWith('\\') || /^[A-Za-z]:/.test(p)) return false
  if (p.includes('..') || p.includes('\\') || p.includes('\0')) return false
  return p.split('/').every((seg) => seg !== '' && seg !== '.')
}

/** `owner/repo` with letters, digits, `-`, `_`, `.`; a part made only of dots is refused. */
export function isRepoSlug(text: string): boolean {
  if (typeof text !== 'string') return false
  const parts = text.split('/')
  return parts.length === 2 && parts.every((p) => SLUG_PART_RE.test(p) && !/^\.+$/.test(p))
}

/** Plugin and marketplace ids passed to `claude`; a leading `-` would read as an option. */
export function isCliId(id: string): boolean {
  return typeof id === 'string' && CLI_ID_RE.test(id) && !id.startsWith('-')
}

/** `SKM_ERR.tooBig` when the files break `SKILL_LIMITS`, else null. */
export function checkLimits(files: { size: number }[]): string | null {
  if (files.length > SKILL_LIMITS.files) return SKM_ERR.tooBig
  let total = 0
  for (const f of files) {
    if (f.size > SKILL_LIMITS.fileBytes) return SKM_ERR.tooBig
    total += f.size
  }
  return total > SKILL_LIMITS.totalBytes ? SKM_ERR.tooBig : null
}

/** One scalar field of a markdown file's YAML frontmatter ('' when absent). Handles quotes and block scalars. */
export function frontmatterField(text: string, key: string): string {
  const fm = text.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---/)
  const lines = fm?.[1].split('\n') ?? []
  const prefix = `${key}:`
  const i = lines.findIndex((l) => l.startsWith(prefix))
  if (i < 0) return ''
  let value = lines[i].slice(prefix.length).trim()
  if (/^[>|][-+]?$/.test(value) || value === '') {
    // YAML block scalar: gather the indented continuation lines.
    const rest: string[] = []
    for (const l of lines.slice(i + 1)) {
      if (!/^\s+\S/.test(l)) break
      rest.push(l.trim())
    }
    value = rest.join(' ')
  }
  return value.replace(/^["']|["']$/g, '')
}

// ---------- Source parsers ----------
/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = any

const TECHLEADS_REPO = 'tech-leads-club/agent-skills'

function bad(what: string): Error {
  return new Error(`resposta inesperada (${what})`)
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '')

/** Tech Leads `skills-registry.json` → one item per skill; category shown by its registry name. */
export function parseTechLeads(json: Json): MarketItem[] {
  if (!json || typeof json !== 'object' || !Array.isArray(json.skills)) throw bad('registry sem skills')
  const cats: Json = json.categories && typeof json.categories === 'object' ? json.categories : {}
  const out: MarketItem[] = []
  for (const s of json.skills) {
    if (!s || typeof s.name !== 'string' || typeof s.path !== 'string' || !Array.isArray(s.files)) continue
    const key = str(s.category)
    out.push({
      id: `techleads:${s.name}`,
      source: 'techleads',
      kind: 'skill',
      name: s.name,
      description: str(s.description),
      category: str(cats[key]?.name) || key || undefined,
      author: str(s.author) || undefined,
      ref: { repo: TECHLEADS_REPO, path: s.path, files: s.files.filter((f: unknown) => typeof f === 'string'), contentHash: str(s.contentHash) }
    })
  }
  return out
}

/** skills.sh `/api/search` → items with repo of origin and installs, most installed first. */
export function parseSkillsSh(json: Json): MarketItem[] {
  if (json && typeof json.error === 'string') throw new Error(json.error)
  if (!json || !Array.isArray(json.skills)) throw bad('busca sem skills')
  const out: MarketItem[] = []
  for (const s of json.skills) {
    if (!s || typeof s.source !== 'string' || typeof s.skillId !== 'string') continue
    out.push({
      id: `skillssh:${s.source}/${s.skillId}`,
      source: 'skillssh',
      kind: 'skill',
      name: str(s.name) || s.skillId,
      description: '',
      author: s.source,
      installs: typeof s.installs === 'number' ? s.installs : 0,
      ref: { repo: s.source, skillId: s.skillId }
    })
  }
  return out.sort((a, b) => (b.installs ?? 0) - (a.installs ?? 0))
}

export interface GithubSkillDir {
  /** Folder in the repo ('' = repo root). */
  dir: string
  /** Folder name (repo name for a root skill). */
  name: string
  /** Git tree sha of the folder; changes whenever anything inside changes. */
  version: string
  /** Files relative to `dir`; files of a nested skill belong to that skill. */
  files: { path: string; size: number }[]
}

/** GitHub `git/trees/<ref>?recursive=1` → every folder holding a `SKILL.md`. `rootSha` is the root tree sha. */
export function parseGithubTree(repo: string, json: Json, rootSha: string = str(json?.sha)): GithubSkillDir[] {
  if (!json || !Array.isArray(json.tree)) throw bad('árvore sem itens')
  const entries: { path: string; type: string; sha: string; size?: number }[] = json.tree.filter(
    (e: Json) => e && typeof e.path === 'string' && typeof e.sha === 'string'
  )
  const treeSha = new Map(entries.filter((e) => e.type === 'tree').map((e) => [e.path, e.sha]))
  const dirs = entries
    .filter((e) => e.type === 'blob' && (e.path === 'SKILL.md' || e.path.endsWith('/SKILL.md')))
    .map((e) => e.path.slice(0, -'SKILL.md'.length).replace(/\/$/, ''))
    .sort()
  const owner = (file: string): string | undefined => {
    let best: string | undefined
    for (const d of dirs) if ((d === '' || file.startsWith(d + '/')) && (best === undefined || d.length > best.length)) best = d
    return best
  }
  const files = new Map<string, { path: string; size: number }[]>(dirs.map((d) => [d, []]))
  for (const e of entries) {
    if (e.type !== 'blob') continue
    const d = owner(e.path)
    if (d === undefined) continue
    files.get(d)!.push({ path: d === '' ? e.path : e.path.slice(d.length + 1), size: typeof e.size === 'number' ? e.size : 0 })
  }
  const repoName = repo.split('/')[1] ?? repo
  return dirs.map((dir) => ({
    dir,
    name: dir === '' ? repoName.toLowerCase() : dir.slice(dir.lastIndexOf('/') + 1),
    version: dir === '' ? rootSha : (treeSha.get(dir) ?? ''),
    files: files.get(dir)!
  }))
}

/** `claude plugin list --available --json` → one item per available plugin; the marketplace doubles as category. */
export function parsePluginsAvailable(json: Json): MarketItem[] {
  if (!json || !Array.isArray(json.available)) throw bad('lista de plugins sem available')
  const out: MarketItem[] = []
  for (const p of json.available) {
    if (!p || typeof p.pluginId !== 'string') continue
    const market = str(p.marketplaceName) || p.pluginId.split('@')[1] || ''
    out.push({
      id: `plugins:${p.pluginId}`,
      source: 'plugins',
      kind: 'plugin',
      name: str(p.name) || p.pluginId.split('@')[0],
      description: str(p.description),
      category: market || undefined,
      author: market || undefined,
      installs: typeof p.installCount === 'number' ? p.installCount : undefined,
      ref: { pluginId: p.pluginId }
    })
  }
  return out
}

export interface InstalledPlugin {
  id: string
  version: string
  scope: 'user' | 'project' | 'local'
  enabled: boolean
  /** Real path of the project, for project and local scopes. */
  projectPath?: string
}

/** `claude plugin list --json` (an array) or the `installed` part of `--available --json`. */
export function parsePluginsInstalled(json: Json): InstalledPlugin[] {
  const list = Array.isArray(json) ? json : json?.installed
  if (!Array.isArray(list)) throw bad('lista de plugins instalados')
  const out: InstalledPlugin[] = []
  for (const p of list) {
    if (!p || typeof p.id !== 'string' || !['user', 'project', 'local'].includes(p.scope)) continue
    out.push({
      id: p.id,
      version: str(p.version),
      scope: p.scope,
      enabled: p.enabled === true,
      ...(typeof p.projectPath === 'string' ? { projectPath: p.projectPath } : {})
    })
  }
  return out
}

export type CliResult =
  | { kind: 'ok'; message: string; data: Record<string, unknown> }
  | { kind: 'failed'; message: string }
  | { kind: 'confirm'; command: string; sha256: string; message: string }

/** First JSON object line of a `claude plugin ... --json` run. */
function firstJsonObject(text: string): Json | null {
  for (const line of text.split('\n')) {
    const t = line.trim()
    if (!t.startsWith('{')) continue
    try {
      const v = JSON.parse(t)
      if (v && typeof v === 'object' && !Array.isArray(v)) return v
    } catch {
      /* human line */
    }
  }
  return null
}

/** Reads the `--json` line of `claude plugin install|update|uninstall|marketplace add`. */
export function parseCliResult(stdout: string, stderr = ''): CliResult {
  const j = firstJsonObject(stdout)
  if (!j) {
    if (/command not found|not found: claude|claude: not found/i.test(stdout + '\n' + stderr)) return { kind: 'failed', message: SKM_ERR.noCli }
    return { kind: 'failed', message: (stderr.trim() || stdout.trim() || 'O comando claude falhou').slice(0, 2000) }
  }
  const message = str(j.message)
  if (j.outcome === 'ok') return { kind: 'ok', message, data: j }
  const shown = j.shownCommand
  if (shown && typeof shown === 'object' && typeof shown.sha256 === 'string' && shown.sha256) {
    return { kind: 'confirm', command: str(shown.command) || message, sha256: shown.sha256, message }
  }
  return { kind: 'failed', message: message || str(j.failureCode) || 'O comando claude falhou' }
}

export interface Hasher {
  update(data: string | Uint8Array): unknown
  /** Hex digest. */
  digest(): string
}

/**
 * Tech Leads `contentHash`: one sha256 over every file in path order, each fed as its path then its bytes.
 * The hasher is injected so this file stays free of node imports.
 */
export function techLeadsHash(files: { path: string; bytes: Uint8Array }[], createSha256: () => Hasher): string {
  const h = createSha256()
  for (const f of [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))) {
    h.update(f.path)
    h.update(f.bytes)
  }
  return h.digest()
}

// ---------- Display rules ----------

/** Lowercase without accents, for search. */
function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

function matches(query: string, ...fields: (string | undefined)[]): boolean {
  const q = fold(query.trim())
  return q === '' || fields.some((f) => f !== undefined && fold(f).includes(q))
}

/** Items whose name or description contain `query` (case and accents ignored), in `category` when one is chosen. */
export function filterItems(items: MarketItem[], query: string, category?: string | null): MarketItem[] {
  return items.filter((i) => (!category || i.category === category) && matches(query, i.name, i.description))
}

/** Distinct categories of the items, sorted. */
export function categoriesOf(items: MarketItem[]): string[] {
  return [...new Set(items.flatMap((i) => (i.category ? [i.category] : [])))].sort((a, b) => a.localeCompare(b))
}

/** What the skills.sh tab shows instead of results: the prompt while the query is under 2 characters. */
export function skillsShPrompt(query: string): string | null {
  return query.trim().length < 2 ? SKM_MSG.typeMore : null
}

export interface InstallTarget {
  scope: InstallScope
  /** Option text in the selector. */
  label: string
  /** How messages name the destination: 'global' or the project name. */
  dest: string
}

/** "Global" then every project; the open worktree's project comes preselected. */
export function installTargets(
  projects: { id: string; name: string }[],
  openProjectId?: string | null
): { options: InstallTarget[]; selected: InstallScope } {
  const options: InstallTarget[] = [
    { scope: { kind: 'global' }, label: 'Global', dest: 'global' },
    ...projects.map((p) => ({ scope: { kind: 'project', projectId: p.id } as InstallScope, label: p.name, dest: p.name }))
  ]
  const open = openProjectId ? projects.find((p) => p.id === openProjectId) : undefined
  return { options, selected: open ? { kind: 'project', projectId: open.id } : { kind: 'global' } }
}

/** Badges of a skill item: "Instalada (global)" and/or "Instalada (<projeto>)". */
export function installedLabels(inGlobal: boolean, inProject: string | null): string[] {
  return [...(inGlobal ? ['Instalada (global)'] : []), ...(inProject ? [`Instalada (${inProject})`] : [])]
}

const SCOPE_LABEL: Record<InstalledPlugin['scope'], string> = { user: 'global', project: 'projeto', local: 'local' }

/**
 * Where a plugin is installed, as "Instalado (<escopo>)". Project and local installs count only for the project
 * whose real path is `projectRealPath` (the CLI reports `projectPath` resolved, e.g. /private/var/...).
 */
export function pluginInstalledLabels(
  pluginId: string,
  installed: InstalledPlugin[],
  projectRealPath: string | null
): { scope: InstalledPlugin['scope']; label: string }[] {
  return installed
    .filter((p) => p.id === pluginId && (p.scope === 'user' || (projectRealPath !== null && p.projectPath === projectRealPath)))
    .map((p) => ({ scope: p.scope, label: `Instalado (${SCOPE_LABEL[p.scope]})` }))
}

/** The install button of an item for the chosen destination. */
export function installAction(o: { installed: boolean; installing: boolean; name: string; dest: string }): {
  label: string
  disabled: boolean
  confirm: string | null
} {
  if (o.installing) return { label: SKM_MSG.installing, disabled: true, confirm: null }
  if (o.installed) return { label: 'Reinstalar', disabled: false, confirm: SKM_MSG.replaceConfirm(o.name, o.dest) }
  return { label: 'Instalar', disabled: false, confirm: null }
}

export interface SkillLike {
  name: string
  scope: 'user' | 'project' | 'plugin'
  description: string
  /** Plugin id, for plugin skills. */
  plugin?: string
}

export interface SkillGroup<T extends SkillLike = SkillLike> {
  scope: SkillLike['scope']
  title: 'Projeto' | 'Global' | 'Plugins'
  count: number
  skills: T[]
  /** "Nenhuma skill" when the group is empty. */
  empty: string | null
}

const GROUPS: { scope: SkillLike['scope']; title: SkillGroup['title'] }[] = [
  { scope: 'project', title: 'Projeto' },
  { scope: 'user', title: 'Global' },
  { scope: 'plugin', title: 'Plugins' }
]

/** Skills tab: Projeto, Global, Plugins; each filtered by `query`, sorted by name, counted after the filter. */
export function groupSkills<T extends SkillLike>(skills: T[], query: string): SkillGroup<T>[] {
  return GROUPS.map(({ scope, title }) => {
    const list = skills.filter((s) => s.scope === scope && matches(query, s.name, s.description)).sort((a, b) => a.name.localeCompare(b.name))
    return { scope, title, count: list.length, skills: list, empty: list.length ? null : SKM_MSG.noSkill }
  })
}

/** Plugin skills belong to their plugin: no "Remover", a note instead. */
export function skillActions(skill: SkillLike): { canRemove: boolean; note: string | null; removeConfirm: string | null } {
  if (skill.scope === 'plugin') {
    const plugin = skill.plugin ?? skill.name.split(':')[0]
    return { canRemove: false, note: SKM_MSG.pluginPart(plugin), removeConfirm: null }
  }
  return { canRemove: true, note: null, removeConfirm: SKM_MSG.removeConfirm(skill.name) }
}

/** True only when both versions are known and differ. */
export function updateAvailable(stored: SkillSourceMeta | null, remoteVersion: string | null): boolean {
  return !!stored && !!stored.version && !!remoteVersion && stored.version !== remoteVersion
}

export function skillBadge(stored: SkillSourceMeta | null, remoteVersion: string | null): { badge: string; action: 'Atualizar' } | null {
  return updateAvailable(stored, remoteVersion) ? { badge: SKM_MSG.updateAvailable, action: 'Atualizar' } : null
}

/** Adds an `owner/repo` to the GitHub list; a repeat leaves the list as it is. */
export function addRepo(repos: string[], text: string): { ok: true; repos: string[] } | { ok: false; error: string } {
  const slug = text.trim()
  if (!isRepoSlug(slug)) return { ok: false, error: SKM_ERR.repoFormat }
  const have = repos.some((r) => r.toLowerCase() === slug.toLowerCase())
  return { ok: true, repos: have ? repos : [...repos, slug] }
}

export function removeRepo(repos: string[], slug: string): string[] {
  return repos.filter((r) => r !== slug)
}

export const DEFAULT_SKILL_REPOS: string[] = ['anthropics/skills']

/** Stored repo list: valid slugs only, first spelling of each kept; anything but an array falls back to the default. */
export function clampSkillRepos(v: unknown): string[] {
  if (!Array.isArray(v)) return [...DEFAULT_SKILL_REPOS]
  const out: string[] = []
  for (const r of v) if (typeof r === 'string' && isRepoSlug(r) && !out.some((o) => o.toLowerCase() === r.toLowerCase())) out.push(r)
  return out
}
