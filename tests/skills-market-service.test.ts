import fs from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { CACHE_MS, MarketCatalog, TECHLEADS_REGISTRY, type CatalogDeps } from '../src/main/services/skillsMarket'
import type { MarketItem, SkillSourceMeta } from '../src/shared/skillsMarket'

const FIX = path.join(__dirname, 'fixtures', 'skills-market')
const fixtureText = (name: string) => fs.readFileSync(path.join(FIX, name), 'utf8')

type Route = { status: number; body: string; headers?: Record<string, string> } | Error
let routes: Map<string, Route>
let calls: { url: string; headers: Record<string, string> }[]
let store: Map<string, unknown>
let clock: number

const API = 'https://api.github.com/repos'
const RAW = 'https://raw.githubusercontent.com'
const COMMIT = 'ca45fc496a3436251f191354091d557da31c15b5'

const json = (v: unknown, status = 200): Route => ({ status, body: JSON.stringify(v) })
const text = (body: string, status = 200): Route => ({ status, body })

beforeEach(() => {
  routes = new Map()
  calls = []
  store = new Map()
  clock = 1_000_000
})

const catalog = (over: Partial<CatalogDeps> = {}) =>
  new MarketCatalog({
    fetch: async (url, init) => {
      calls.push({ url, headers: init?.headers ?? {} })
      const r = routes.get(url)
      if (!r) return { ok: false, status: 404, headers: new Headers(), text: async () => 'Not Found' }
      if (r instanceof Error) throw r
      return { ok: r.status >= 200 && r.status < 300, status: r.status, headers: new Headers(r.headers), text: async () => r.body }
    },
    cache: { get: (k) => store.get(k), set: (k, v) => void store.set(k, v) },
    now: () => clock,
    ...over
  })

/** anthropics/skills at COMMIT, from the trimmed live tree. */
function serveAnthropics(): void {
  routes.set(`${API}/anthropics/skills/commits/HEAD`, json({ sha: COMMIT, commit: { tree: { sha: 'roottree' } } }))
  routes.set(`${API}/anthropics/skills/git/trees/${COMMIT}?recursive=1`, text(fixtureText('github-tree.json')))
  routes.set(`${RAW}/anthropics/skills/${COMMIT}/skills/algorithmic-art/SKILL.md`, text('---\nname: algorithmic-art\ndescription: Arte com p5.js\n---\n# Art'))
  routes.set(`${RAW}/anthropics/skills/${COMMIT}/skills/brand-guidelines/SKILL.md`, text('---\nname: brand\ndescription: "Cores da marca"\n---\n'))
  routes.set(`${RAW}/anthropics/skills/${COMMIT}/template/SKILL.md`, text('---\nname: template-skill\ndescription: Modelo\n---\n'))
}

describe('MarketCatalog techleads', () => {
  it('lists the registry and resolves files with encoded paths and the registry hash', async () => {
    routes.set(TECHLEADS_REGISTRY, text(fixtureText('techleads-registry.json')))
    const { items, errors } = await catalog().list('techleads')
    expect(errors).toEqual([])
    const adr = items.find((i) => i.name === 'create-adr')!
    expect(adr.category).toBe('Skill & Agent Creation')
    const resolved = await catalog().resolve(adr)
    const base = 'https://raw.githubusercontent.com/tech-leads-club/agent-skills/main/packages/skills-catalog/skills/(creation)/create-adr'
    expect(resolved).toEqual({
      name: 'create-adr',
      meta: {
        source: 'techleads',
        itemId: 'techleads:create-adr',
        repo: 'tech-leads-club/agent-skills',
        path: '(creation)/create-adr',
        version: '47ec663c849e8c1620c6f33a7be0055acdcf838c27ab7c16f44260244b80195a'
      },
      files: [
        { path: 'README.md', url: `${base}/README.md` },
        { path: 'SKILL.md', url: `${base}/SKILL.md` }
      ],
      contentHash: '47ec663c849e8c1620c6f33a7be0055acdcf838c27ab7c16f44260244b80195a'
    })
  })

  it('failed source message', async () => {
    routes.set(TECHLEADS_REGISTRY, text('oops', 500))
    await expect(catalog().list('techleads')).rejects.toThrow('Não foi possível carregar Tech Leads: HTTP 500')
    routes.set(TECHLEADS_REGISTRY, text('<html>not json'))
    await expect(catalog().list('techleads')).rejects.toThrow('Não foi possível carregar Tech Leads: JSON inválido')
    routes.set(TECHLEADS_REGISTRY, new Error('getaddrinfo ENOTFOUND raw.githubusercontent.com'))
    await expect(catalog().list('techleads')).rejects.toThrow('Não foi possível carregar Tech Leads: getaddrinfo ENOTFOUND raw.githubusercontent.com')
    routes.set(`https://skills.sh/api/search?q=react&limit=50`, text('down', 503))
    await expect(catalog().list('skillssh', { query: 'react' })).rejects.toThrow('Não foi possível carregar skills.sh: HTTP 503')
    // The other source keeps working.
    routes.set(TECHLEADS_REGISTRY, text(fixtureText('techleads-registry.json')))
    expect((await catalog().list('techleads')).items).toHaveLength(4)
  })

  it('a slow source reports a timeout as the reason', async () => {
    const slow = catalog({
      timeoutMs: 20,
      fetch: (_url, init) =>
        new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('x'), { name: 'TimeoutError' }))))
    })
    await expect(slow.list('techleads')).rejects.toThrow('Não foi possível carregar Tech Leads: tempo esgotado')
  })

  it('cache serves for an hour unless forced', async () => {
    routes.set(TECHLEADS_REGISTRY, text(fixtureText('techleads-registry.json')))
    const c = catalog()
    await c.list('techleads')
    expect(calls).toHaveLength(1)
    routes.set(TECHLEADS_REGISTRY, text('broken', 500))
    clock += CACHE_MS - 1
    expect((await c.list('techleads')).items).toHaveLength(4)
    expect(calls).toHaveLength(1)
    await expect(c.list('techleads', { force: true })).rejects.toThrow('HTTP 500')
    expect(calls).toHaveLength(2)
    routes.set(TECHLEADS_REGISTRY, text(JSON.stringify({ skills: [] })))
    expect((await c.list('techleads', { force: true })).items).toEqual([])
    clock += CACHE_MS - 1
    expect((await c.list('techleads')).items).toEqual([])
    clock += 1
    routes.set(TECHLEADS_REGISTRY, text(fixtureText('techleads-registry.json')))
    expect((await c.list('techleads')).items).toHaveLength(4)
    expect(calls).toHaveLength(4)
  })
})

describe('MarketCatalog skills.sh', () => {
  it('searches only from 2 characters, most installed first', async () => {
    routes.set('https://skills.sh/api/search?q=react&limit=50', text(fixtureText('skillssh-search.json')))
    expect(await catalog().list('skillssh', { query: 'r' })).toEqual({ items: [], errors: [] })
    expect(calls).toEqual([])
    const { items } = await catalog().list('skillssh', { query: ' react ' })
    expect(items[0].installs).toBe(1215670)
    expect(items.map((i) => i.author)).toContain('vercel-labs/agent-skills')
  })

  it('resolves a skills.sh result to the folder of its repo', async () => {
    routes.set(`${API}/o/r/commits/HEAD`, json({ sha: 'c1', commit: { tree: { sha: 't0' } } }))
    routes.set(
      `${API}/o/r/git/trees/c1?recursive=1`,
      json({
        sha: 'c1',
        tree: [
          { path: 'skills', type: 'tree', sha: 't1' },
          { path: 'skills/react-best', type: 'tree', sha: 'treeA' },
          { path: 'skills/react-best/SKILL.md', type: 'blob', sha: 'b1', size: 10 },
          { path: 'skills/react-best/rules/a.md', type: 'blob', sha: 'b2', size: 10 },
          { path: 'skills/pdf', type: 'tree', sha: 'treeB' },
          { path: 'skills/pdf/SKILL.md', type: 'blob', sha: 'b3', size: 10 }
        ]
      })
    )
    routes.set(`${RAW}/o/r/c1/skills/react-best/SKILL.md`, text('---\nname: vercel-react-best\ndescription: React\n---\n# React body'))
    routes.set(`${RAW}/o/r/c1/skills/pdf/SKILL.md`, text('---\nname: pdf\ndescription: PDF\n---\n'))
    const ss = (skillId: string): MarketItem => ({
      id: `skillssh:o/r/${skillId}`,
      source: 'skillssh',
      kind: 'skill',
      name: skillId,
      description: '',
      author: 'o/r',
      installs: 5,
      ref: { repo: 'o/r', skillId }
    })
    const byFrontmatter = await catalog().resolve(ss('vercel-react-best'))
    expect(byFrontmatter).toEqual({
      name: 'vercel-react-best',
      meta: { source: 'skillssh', itemId: 'skillssh:o/r/vercel-react-best', repo: 'o/r', path: 'skills/react-best', version: 'treeA' },
      files: [
        { path: 'SKILL.md', url: `${RAW}/o/r/c1/skills/react-best/SKILL.md`, size: 10 },
        { path: 'rules/a.md', url: `${RAW}/o/r/c1/skills/react-best/rules/a.md`, size: 10 }
      ]
    })
    expect((await catalog().resolve(ss('pdf'))).meta.path).toBe('skills/pdf')
    expect(await catalog().skillMd(ss('vercel-react-best'))).toMatch(/# React body/)
    await expect(catalog().resolve(ss('missing'))).rejects.toThrow('A pasta não contém SKILL.md')
    await expect(catalog().resolve({ ...ss('lark'), ref: { repo: 'open.feishu.cn', skillId: 'lark' } })).rejects.toThrow(
      'Não foi possível carregar open.feishu.cn'
    )
  })
})

describe('MarketCatalog github', () => {
  it('github lists folders with SKILL.md and descriptions', async () => {
    serveAnthropics()
    const { items, errors } = await catalog().list('github', { repos: ['anthropics/skills'] })
    expect(errors).toEqual([])
    expect(items.map((i) => [i.name, i.description, i.author])).toEqual([
      ['algorithmic-art', 'Arte com p5.js', 'anthropics/skills'],
      ['brand-guidelines', 'Cores da marca', 'anthropics/skills'],
      ['template', 'Modelo', 'anthropics/skills']
    ])
    expect(items[0]).toMatchObject({ id: 'github:anthropics/skills:skills/algorithmic-art', source: 'github', kind: 'skill' })
    const resolved = await catalog().resolve(items[0])
    expect(resolved.meta).toEqual({
      source: 'github',
      itemId: 'github:anthropics/skills:skills/algorithmic-art',
      repo: 'anthropics/skills',
      path: 'skills/algorithmic-art',
      version: items[0].ref.version
    })
    expect(items[0].ref.version).toMatch(/^4aef6bca/)
    expect(resolved.files.map((f) => f.url)).toContain(`${RAW}/anthropics/skills/${COMMIT}/skills/algorithmic-art/templates/viewer.html`)
  })

  it('sends the gh token to the GitHub API', async () => {
    serveAnthropics()
    await catalog({ token: async () => 'gho_secret' }).list('github', { repos: ['anthropics/skills'] })
    const api = calls.filter((c) => c.url.startsWith('https://api.github.com/'))
    expect(api).toHaveLength(2)
    for (const c of api) expect(c.headers.Authorization).toBe('Bearer gho_secret')
    expect(calls.filter((c) => !c.url.startsWith('https://api.github.com/')).every((c) => !c.headers.Authorization)).toBe(true)
  })

  it('gh token is read again until found and on Recarregar', async () => {
    serveAnthropics()
    const tokens: (string | null)[] = [null, 'gho_first', 'gho_second']
    let reads = 0
    const c = catalog({ token: async () => tokens[Math.min(reads++, tokens.length - 1)] })
    const auth = () => calls.filter((x) => x.url.endsWith('/commits/HEAD')).map((x) => x.headers.Authorization ?? null)
    await c.list('github', { repos: ['anthropics/skills'] })
    // No token yet (gh logged out): nothing is kept, so the next load reads it again, as after `gh auth login`.
    clock += CACHE_MS
    await c.list('github', { repos: ['anthropics/skills'] })
    expect(reads).toBe(2)
    // A token found is kept for later loads.
    clock += CACHE_MS
    await c.list('github', { repos: ['anthropics/skills'] })
    expect(reads).toBe(2)
    // "Recarregar" reads it again.
    await c.list('github', { repos: ['anthropics/skills'], force: true })
    expect(reads).toBe(3)
    expect(auth()).toEqual([null, 'Bearer gho_first', 'Bearer gho_first', 'Bearer gho_second'])
  })

  it('skillMd fetches the remote SKILL.md', async () => {
    serveAnthropics()
    const { items } = await catalog().list('github', { repos: ['anthropics/skills'] })
    expect(await catalog().skillMd(items[0])).toBe('---\nname: algorithmic-art\ndescription: Arte com p5.js\n---\n# Art')
    routes.set(
      'https://raw.githubusercontent.com/tech-leads-club/agent-skills/main/packages/skills-catalog/skills/(creation)/create-adr/SKILL.md',
      text(fixtureText('create-adr/SKILL.md'))
    )
    routes.set(TECHLEADS_REGISTRY, text(fixtureText('techleads-registry.json')))
    const adr = (await catalog().list('techleads')).items.find((i) => i.name === 'create-adr')!
    expect(await catalog().skillMd(adr)).toBe(fixtureText('create-adr/SKILL.md'))
  })

  it('repo without skills reports none found', async () => {
    serveAnthropics()
    routes.set(`${API}/o/empty/commits/HEAD`, json({ sha: 'c9', commit: { tree: { sha: 't9' } } }))
    routes.set(`${API}/o/empty/git/trees/c9?recursive=1`, json({ sha: 'c9', tree: [{ path: 'README.md', type: 'blob', sha: 'x', size: 1 }] }))
    // o/ghost has no routes: GitHub answers 404.
    const { items, errors } = await catalog().list('github', { repos: ['o/empty', 'anthropics/skills', 'o/ghost'] })
    expect(errors).toEqual(['Nenhuma skill encontrada em o/empty', 'Nenhuma skill encontrada em o/ghost'])
    expect(items).toHaveLength(3)
  })

  it('github rate limit message', async () => {
    for (const status of [403, 429]) {
      routes.set(`${API}/anthropics/skills/commits/HEAD`, text('{"message":"API rate limit exceeded"}', status))
      const { items, errors } = await catalog().list('github', { repos: ['anthropics/skills'], force: true })
      expect(items).toEqual([])
      expect(errors).toEqual(['Limite da API do GitHub atingido. Tente mais tarde ou rode `gh auth login`.'])
    }
  })

  it('github 403 is the rate limit only when GitHub says so', async () => {
    const LIMIT = 'Limite da API do GitHub atingido. Tente mais tarde ou rode `gh auth login`.'
    const cases: [Route, string][] = [
      [text('{"message":"Resource not accessible by personal access token"}', 403), 'Não foi possível carregar anthropics/skills: HTTP 403'],
      [{ status: 403, body: '{"message":"Repository access blocked"}', headers: { 'x-ratelimit-remaining': '42' } }, 'Não foi possível carregar anthropics/skills: HTTP 403'],
      [{ status: 403, body: '{"message":"Forbidden"}', headers: { 'x-ratelimit-remaining': '0' } }, LIMIT],
      [text('{"message":"You have exceeded a secondary rate limit."}', 403), LIMIT],
      [text('', 429), LIMIT]
    ]
    for (const [route, message] of cases) {
      routes.set(`${API}/anthropics/skills/commits/HEAD`, route)
      const { items, errors } = await catalog().list('github', { repos: ['anthropics/skills'], force: true })
      expect(items).toEqual([])
      expect(errors).toEqual([message])
    }
  })
})

describe('MarketCatalog updates', () => {
  const meta = (over: Partial<SkillSourceMeta>): SkillSourceMeta => ({
    source: 'github',
    itemId: 'github:anthropics/skills:skills/brand-guidelines',
    repo: 'anthropics/skills',
    path: 'skills/brand-guidelines',
    version: 'old',
    installedAt: '2026-11-04T00:00:00.000Z',
    ...over
  })

  it('remote version comes from the tree sha or the registry hash', async () => {
    serveAnthropics()
    routes.set(TECHLEADS_REGISTRY, text(fixtureText('techleads-registry.json')))
    expect(await catalog().remoteVersion(meta({}))).toMatch(/^1dc8bd35/)
    expect(await catalog().remoteVersion(meta({ source: 'skillssh' }))).toMatch(/^1dc8bd35/)
    expect(await catalog().remoteVersion(meta({ source: 'techleads', itemId: 'techleads:create-adr', repo: 'tech-leads-club/agent-skills' }))).toBe(
      '47ec663c849e8c1620c6f33a7be0055acdcf838c27ab7c16f44260244b80195a'
    )
    expect(await catalog().remoteVersion(meta({ path: 'skills/gone' }))).toBeNull()
  })

  it('a failed remote check gives no version', async () => {
    routes.set(`${API}/anthropics/skills/commits/HEAD`, text('down', 500))
    expect(await catalog().remoteVersion(meta({}))).toBeNull()
  })

  it('skills without source meta are not checked', async () => {
    serveAnthropics()
    expect(await catalog().remoteVersion(null)).toBeNull()
    expect(calls).toEqual([])
  })
})
