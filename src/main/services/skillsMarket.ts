// Fetches and caches the skill catalogs (Tech Leads, skills.sh, GitHub repos) and turns an item into files to download.
// Network, cache and clock are injected; the app passes net.fetch and the SQLite KV.
import {
  SKM_ERR,
  frontmatterField,
  isRepoSlug,
  parseGithubTree,
  parseSkillsSh,
  parseTechLeads,
  type MarketItem,
  type SkillSourceMeta
} from '@shared/skillsMarket'
import type { ResolvedSkill } from './skillInstaller'

export type CatalogSource = 'techleads' | 'skillssh' | 'github'

export type FetchLike = (
  url: string,
  init?: { headers?: Record<string, string>; signal?: AbortSignal }
) => Promise<{ ok: boolean; status: number; headers?: { get(name: string): string | null }; text(): Promise<string> }>

export interface CatalogDeps {
  fetch: FetchLike
  cache: { get(key: string): unknown; set(key: string, value: unknown): void }
  now: () => number
  /** Reads the GitHub token (`gh auth token`), or null for anonymous calls. The catalog keeps a token found, never a null. */
  token?: () => Promise<string | null>
  /** Per request; default 20 s. */
  timeoutMs?: number
}

export interface CatalogList {
  items: MarketItem[]
  /** Per-repo failures of the GitHub tab; the other repos still list. */
  errors: string[]
}

export const CACHE_MS = 60 * 60 * 1000
export const TECHLEADS_REGISTRY = 'https://raw.githubusercontent.com/tech-leads-club/agent-skills/main/packages/skills-catalog/skills-registry.json'
const TECHLEADS_FILES = 'https://raw.githubusercontent.com/tech-leads-club/agent-skills/main/packages/skills-catalog/skills'
const SKILLSSH_SEARCH = 'https://skills.sh/api/search'
const GITHUB_API = 'https://api.github.com'
const GITHUB_RAW = 'https://raw.githubusercontent.com'
const LABEL = { techleads: 'Tech Leads', skillssh: 'skills.sh' }

/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
type Json = any

const encodePath = (p: string): string => p.split('/').map(encodeURIComponent).join('/')
const errText = (e: unknown): string => (e instanceof Error ? e.message : String(e))

class HttpError extends Error {
  /** GitHub's own signal of its rate limit: `x-ratelimit-remaining: 0` or a body that says "rate limit". */
  rateLimited: boolean

  constructor(
    public status: number,
    headers: { get(name: string): string | null } | undefined,
    body: string
  ) {
    super(`HTTP ${status}`)
    this.rateLimited = headers?.get('x-ratelimit-remaining') === '0' || /rate limit/i.test(body)
  }
}

export class MarketCatalog {
  /** The token read last; null = read it again (none yet, or "Recarregar"). */
  private token: Promise<string | null> | null = null

  constructor(private deps: CatalogDeps) {}

  /** Body text of a 200 response; network failures and timeouts become `Error(motivo)`, other statuses `HttpError`. */
  private async get(url: string, headers: Record<string, string> = {}): Promise<string> {
    let res: Awaited<ReturnType<FetchLike>>
    try {
      res = await this.deps.fetch(url, { headers, signal: AbortSignal.timeout(this.deps.timeoutMs ?? 20_000) })
    } catch (e) {
      const name = (e as { name?: string })?.name
      throw new Error(name === 'TimeoutError' || name === 'AbortError' ? 'tempo esgotado' : errText(e))
    }
    if (!res.ok) throw new HttpError(res.status, res.headers, await res.text().catch(() => ''))
    return res.text()
  }

  private async getJson(url: string, headers?: Record<string, string>): Promise<unknown> {
    const text = await this.get(url, headers)
    try {
      return JSON.parse(text)
    } catch {
      throw new Error('JSON inválido')
    }
  }

  private async cached<T>(key: string, force: boolean, load: () => Promise<T>): Promise<T> {
    const hit = this.deps.cache.get(key) as { at?: number; data?: T } | null | undefined
    if (!force && hit && typeof hit.at === 'number' && hit.data !== undefined && this.deps.now() - hit.at < CACHE_MS) return hit.data
    const data = await load()
    this.deps.cache.set(key, { at: this.deps.now(), data })
    return data
  }

  private async githubHeaders(): Promise<Record<string, string>> {
    const read = (this.token ??= Promise.resolve(this.deps.token?.() ?? null).catch(() => null))
    const token = await read
    // gh logged out or missing: keep nothing, so a later `gh auth login` takes effect without a restart.
    if (!token && this.token === read) this.token = null
    return { Accept: 'application/vnd.github+json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }
  }

  private techleads(force: boolean): Promise<MarketItem[]> {
    return this.cached('market:techleads', force, async () => {
      try {
        return parseTechLeads(await this.getJson(TECHLEADS_REGISTRY))
      } catch (e) {
        throw new Error(SKM_ERR.load(LABEL.techleads, errText(e)))
      }
    })
  }

  private async skillsSh(query: string): Promise<MarketItem[]> {
    const q = query.trim()
    if (q.length < 2) return []
    try {
      return parseSkillsSh(await this.getJson(`${SKILLSSH_SEARCH}?q=${encodeURIComponent(q)}&limit=50`))
    } catch (e) {
      throw new Error(SKM_ERR.load(LABEL.skillssh, errText(e)))
    }
  }

  /**
   * Skills of one GitHub repo, read at its HEAD commit: `commits/HEAD` gives the commit and root tree, the recursive
   * tree gives every folder with SKILL.md (version = that folder's tree sha), and each SKILL.md gives the description.
   */
  private githubRepo(repo: string, force: boolean): Promise<MarketItem[]> {
    return this.cached(`market:github:${repo}`, force, async () => {
      const headers = await this.githubHeaders()
      const call = async (url: string): Promise<Json> => {
        try {
          return await this.getJson(url, headers)
        } catch (e) {
          if (e instanceof HttpError && (e.status === 429 || (e.status === 403 && e.rateLimited))) throw new Error(SKM_ERR.rateLimit)
          if (e instanceof HttpError && (e.status === 404 || e.status === 409)) throw new Error(SKM_ERR.noSkills(repo))
          throw new Error(SKM_ERR.load(repo, errText(e)))
        }
      }
      const commit = await call(`${GITHUB_API}/repos/${repo}/commits/HEAD`)
      const sha: string = commit?.sha
      if (typeof sha !== 'string') throw new Error(SKM_ERR.load(repo, 'resposta inesperada (commit)'))
      const tree = await call(`${GITHUB_API}/repos/${repo}/git/trees/${sha}?recursive=1`)
      let dirs
      try {
        dirs = parseGithubTree(repo, tree, typeof commit?.commit?.tree?.sha === 'string' ? commit.commit.tree.sha : sha)
      } catch (e) {
        throw new Error(SKM_ERR.load(repo, errText(e)))
      }
      if (!dirs.length) throw new Error(SKM_ERR.noSkills(repo))
      return Promise.all(
        dirs.map(async (d): Promise<MarketItem> => {
          const md = await this.get(rawUrl(repo, sha, d.dir, 'SKILL.md')).catch(() => '')
          return {
            id: `github:${repo}:${d.dir}`,
            source: 'github',
            kind: 'skill',
            name: d.name,
            description: frontmatterField(md, 'description'),
            author: repo,
            ref: { repo, path: d.dir, files: d.files.map((f) => f.path), sizes: d.files.map((f) => f.size), commit: sha, version: d.version, skillName: frontmatterField(md, 'name') }
          }
        })
      )
    })
  }

  async list(source: CatalogSource, opts: { query?: string; repos?: string[]; force?: boolean } = {}): Promise<CatalogList> {
    const force = opts.force === true
    if (force) this.token = null
    if (source === 'techleads') return { items: await this.techleads(force), errors: [] }
    if (source === 'skillssh') return { items: await this.skillsSh(opts.query ?? ''), errors: [] }
    const results = await Promise.all(
      (opts.repos ?? []).map(async (repo) => {
        if (!isRepoSlug(repo)) return { items: [], error: SKM_ERR.repoFormat }
        try {
          return { items: await this.githubRepo(repo, force), error: null }
        } catch (e) {
          return { items: [], error: errText(e) }
        }
      })
    )
    return { items: results.flatMap((r) => r.items), errors: results.flatMap((r) => (r.error ? [r.error] : [])) }
  }

  /**
   * The item with this id in main's own catalog (cached listings), never the renderer's copy. A skills.sh id is rebuilt
   * from its parts (`skillssh:<repo>/<skillId>`); `resolve` then finds its folder in the GitHub repo. Null when unknown.
   */
  async lookup(id: string): Promise<MarketItem | null> {
    if (typeof id !== 'string') return null
    if (id.startsWith('techleads:')) return (await this.techleads(false)).find((i) => i.id === id) ?? null
    if (id.startsWith('github:')) {
      const rest = id.slice('github:'.length)
      const repo = rest.slice(0, Math.max(rest.indexOf(':'), 0))
      if (!isRepoSlug(repo)) return null
      return (await this.githubRepo(repo, false)).find((i) => i.id === id) ?? null
    }
    if (id.startsWith('skillssh:')) {
      const rest = id.slice('skillssh:'.length)
      const cut = rest.lastIndexOf('/')
      const repo = rest.slice(0, Math.max(cut, 0))
      const skillId = rest.slice(cut + 1)
      if (cut < 1 || !skillId) return null
      return { id, source: 'skillssh', kind: 'skill', name: skillId, description: '', author: repo, ref: { repo, skillId } }
    }
    return null
  }

  /** The GitHub item a skills.sh result points at: folder named `skillId`, else the one whose frontmatter name is `skillId`. */
  private async skillsShTarget(item: MarketItem): Promise<MarketItem> {
    const repo = item.ref.repo ?? ''
    const id = item.ref.skillId ?? ''
    if (!isRepoSlug(repo)) throw new Error(SKM_ERR.load(repo || LABEL.skillssh, 'a origem não é um repo do GitHub'))
    const items = await this.githubRepo(repo, false)
    const hit = items.find((i) => i.name === id) ?? items.find((i) => i.ref.skillName === id)
    if (!hit) throw new Error(SKM_ERR.noSkillMd)
    return hit
  }

  /** Text of the item's remote SKILL.md. */
  async skillMd(item: MarketItem): Promise<string> {
    const label = item.source === 'github' ? (item.ref.repo ?? 'GitHub') : (LABEL[item.source as keyof typeof LABEL] ?? item.source)
    const target = item.source === 'skillssh' ? await this.skillsShTarget(item) : item
    const url = this.fileUrl(target, 'SKILL.md')
    try {
      return await this.get(url)
    } catch (e) {
      throw new Error(SKM_ERR.load(label, errText(e)))
    }
  }

  private fileUrl(item: MarketItem, file: string): string {
    if (item.source === 'techleads') return `${TECHLEADS_FILES}/${encodePath(`${item.ref.path}/${file}`)}`
    if (item.source === 'github') return rawUrl(item.ref.repo ?? '', item.ref.commit ?? 'HEAD', item.ref.path ?? '', file)
    throw new Error(SKM_ERR.noSkillMd)
  }

  /** Files to download and the version to record, for the installer. Installs as `item.name`. */
  async resolve(item: MarketItem): Promise<ResolvedSkill> {
    if (item.source === 'techleads') {
      return {
        name: item.name,
        meta: { source: 'techleads', itemId: item.id, repo: item.ref.repo ?? '', path: item.ref.path ?? '', version: item.ref.contentHash ?? '' },
        files: (item.ref.files ?? []).map((f) => ({ path: f, url: this.fileUrl(item, f) })),
        ...(item.ref.contentHash ? { contentHash: item.ref.contentHash } : {})
      }
    }
    const target = item.source === 'skillssh' ? await this.skillsShTarget(item) : item.source === 'github' ? item : null
    if (!target) throw new Error(SKM_ERR.noSkillMd)
    return {
      name: item.name,
      meta: { source: item.source as 'github' | 'skillssh', itemId: item.id, repo: target.ref.repo ?? '', path: target.ref.path ?? '', version: target.ref.version ?? '' },
      files: (target.ref.files ?? []).map((f, i) => {
        const size = target.ref.sizes?.[i]
        return { path: f, url: this.fileUrl(target, f), ...(typeof size === 'number' ? { size } : {}) }
      })
    }
  }

  /** Current remote version of an installed skill; null when it has no source meta or the check fails. */
  async remoteVersion(meta: SkillSourceMeta | null): Promise<string | null> {
    if (!meta) return null
    // `.iaide-source.json` can come from a cloned repo: only an `owner/repo` reaches the GitHub API (and the gh token).
    if (!isRepoSlug(meta.repo)) return null
    try {
      if (meta.source === 'techleads') return (await this.techleads(false)).find((i) => i.id === meta.itemId)?.ref.contentHash || null
      return (await this.githubRepo(meta.repo, false)).find((i) => i.ref.path === meta.path)?.ref.version || null
    } catch {
      return null
    }
  }
}

function rawUrl(repo: string, ref: string, dir: string, file: string): string {
  return `${GITHUB_RAW}/${repo}/${ref}/${encodePath(dir ? `${dir}/${file}` : file)}`
}
