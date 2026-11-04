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
  tooBig: 'Skill grande demais',
  hash: 'Conteúdo não confere com o registry',
  noProject: 'Projeto não encontrado',
  noCli: 'Claude Code CLI não encontrado',
  repoFormat: 'Use o formato owner/repo',
  noSkills: (repo: string) => `Nenhuma skill encontrada em ${repo}`,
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
