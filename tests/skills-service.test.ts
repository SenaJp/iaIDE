import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { SkillInstaller } from '../src/main/services/skillInstaller'
import { MarketCatalog, TECHLEADS_REGISTRY } from '../src/main/services/skillsMarket'
import { SkillsService } from '../src/main/services/skillsService'
import type { MarketItem } from '../src/shared/skillsMarket'
import type { SkillInfo } from '../src/shared/types'

const FIX = path.join(__dirname, 'fixtures', 'skills-market')
const TL_BASE = 'https://raw.githubusercontent.com/tech-leads-club/agent-skills/main/packages/skills-catalog/skills/(creation)/create-adr'
const ADR_HASH = '47ec663c849e8c1620c6f33a7be0055acdcf838c27ab7c16f44260244b80195a'

let tmp: string
let home: string
let repo: string
let wt: string
let trashDir: string
let routes: Map<string, string>
let downloads: string[]
let trashed: string[]
let confirms: string[]
let confirmAnswer: boolean
let readSkillsCalls: string[]
let changed: { scope: string; root: string }[]

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'iaide-skills-svc-')))
  home = path.join(tmp, 'claude')
  repo = path.join(tmp, 'repo')
  wt = path.join(tmp, 'worktrees', 'feature')
  trashDir = path.join(tmp, 'Trash')
  for (const d of [home, repo, wt, trashDir]) fs.mkdirSync(d, { recursive: true })
  routes = new Map([[TECHLEADS_REGISTRY, fs.readFileSync(path.join(FIX, 'techleads-registry.json'), 'utf8')]])
  downloads = []
  trashed = []
  confirms = []
  confirmAnswer = true
  readSkillsCalls = []
  changed = []
})

afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }))

const write = (file: string, text: string): void => {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, text)
}

/** Every file under `dir` with its bytes (base64), for byte-for-byte comparisons. */
function snapshot(dir: string): Record<string, string> {
  const out: Record<string, string> = {}
  if (!fs.existsSync(dir)) return out
  for (const e of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
    const full = path.join(e.parentPath, e.name)
    out[path.relative(dir, full) + (e.isDirectory() ? '/' : '')] = e.isDirectory() ? '' : fs.readFileSync(full).toString('base64')
  }
  return out
}

function service(): SkillsService {
  const installer = new SkillInstaller({
    claudeHome: home,
    repoPathOf: (id) => (id === 'p1' ? repo : null),
    download: async (url) => {
      downloads.push(url)
      const file = url.startsWith(TL_BASE + '/') ? path.join(FIX, 'create-adr', url.slice(TL_BASE.length + 1)) : null
      if (!file || !fs.existsSync(file)) throw new Error(`404 ${url}`)
      return new Uint8Array(fs.readFileSync(file))
    },
    trash: async (p) => {
      const to = path.join(trashDir, `${path.basename(p)}-${trashed.length}`)
      fs.renameSync(p, to)
      trashed.push(p)
    }
  })
  const catalog = new MarketCatalog({
    fetch: async (url) => {
      const body = routes.get(url)
      return body === undefined
        ? { ok: false, status: 404, text: async () => 'Not Found' }
        : { ok: true, status: 200, text: async () => body }
    },
    cache: { get: () => undefined, set: () => undefined },
    now: () => 0
  })
  const worktrees = [
    { path: repo, projectId: 'p1' },
    { path: wt, projectId: 'p1' }
  ]
  return new SkillsService({
    claudeHome: home,
    // Same lookup as WorktreeService.locate: the deepest registered worktree containing the path.
    worktree: (root) =>
      worktrees.filter((w) => root === w.path || root.startsWith(w.path + '/')).sort((a, b) => b.path.length - a.path.length)[0] ?? null,
    project: (id) => (id === 'p1' ? { name: 'demo', repoPath: repo } : null),
    installer,
    catalog,
    confirm: async (message) => {
      confirms.push(message)
      return confirmAnswer
    },
    readSkills: (root) => {
      readSkillsCalls.push(root)
      const skills: SkillInfo[] = []
      for (const [scope, dir] of [
        ['project', path.join(root, '.claude', 'skills')],
        ['user', path.join(home, 'skills')]
      ] as const) {
        if (!fs.existsSync(dir)) continue
        for (const name of fs.readdirSync(dir)) {
          const md = path.join(dir, name, 'SKILL.md')
          if (fs.existsSync(md)) skills.push({ name, scope, path: md, description: '' })
        }
      }
      return skills
    },
    changed: (ev) => changed.push(ev)
  })
}

/** The Tech Leads item as the renderer could send it back: same id, anything else in `ref`. */
const rendererItem = (over: Partial<MarketItem> = {}): MarketItem => ({
  id: 'techleads:create-adr',
  source: 'techleads',
  kind: 'skill',
  name: 'create-adr',
  description: '',
  ref: { repo: 'tech-leads-club/agent-skills', path: '(creation)/create-adr', files: ['README.md', 'SKILL.md'], contentHash: ADR_HASH },
  ...over
})

describe('SkillsService worktree guard', () => {
  it('unknown worktree refused before any fs work', async () => {
    const svc = service()
    const evil = path.join(tmp, 'evil')
    write(path.join(evil, '.claude', 'skills', 'pdf', 'SKILL.md'), 'not yours')
    write(path.join(home, 'skills', 'pdf', 'SKILL.md'), 'global pdf')
    const before = { evil: snapshot(evil), home: snapshot(home) }
    for (const root of [evil, path.join(wt, 'sub'), `${wt}/`, '', 42 as unknown as string]) {
      expect(() => svc.list(root)).toThrow('Worktree desconhecida')
      expect(() => svc.read(root, 'project', 'pdf')).toThrow('Worktree desconhecida')
      await expect(svc.remove(root, 'project', 'pdf')).rejects.toThrow('Worktree desconhecida')
      await expect(svc.remove(root, 'user', 'pdf')).rejects.toThrow('Worktree desconhecida')
      await expect(svc.updates(root)).rejects.toThrow('Worktree desconhecida')
      await expect(svc.update(root, 'project', 'pdf')).rejects.toThrow('Worktree desconhecida')
    }
    expect(readSkillsCalls).toEqual([])
    expect(confirms).toEqual([])
    expect(trashed).toEqual([])
    expect(downloads).toEqual([])
    expect({ evil: snapshot(evil), home: snapshot(home) }).toEqual(before)

    // A registered worktree: the dirs come from its record, `<worktree>/.claude/skills` and `<claudeHome>/skills`.
    write(path.join(wt, '.claude', 'skills', 'pdf', 'SKILL.md'), 'worktree pdf')
    expect(svc.list(wt).map((s) => `${s.scope}:${s.name}`)).toEqual(['project:pdf', 'user:pdf'])
    expect(svc.read(wt, 'project', 'pdf')).toBe('worktree pdf')
    expect(await svc.remove(wt, 'project', 'pdf')).toBe(true)
    expect(await svc.remove(wt, 'user', 'pdf')).toBe(true)
    expect(trashed).toEqual([path.join(wt, '.claude', 'skills', 'pdf'), path.join(home, 'skills', 'pdf')])
    expect(confirms).toEqual(['Mover pdf para a Lixeira?', 'Mover pdf para a Lixeira?'])
    expect(changed).toEqual([
      { scope: 'project', root: wt },
      { scope: 'global', root: home }
    ])
    expect(snapshot(evil)).toEqual(before.evil)
  })
})

describe('SkillsService install', () => {
  it('cancelled replace leaves the folder and downloads nothing', async () => {
    const svc = service()
    for (const [scope, dir, dest] of [
      [{ kind: 'global' } as const, path.join(home, 'skills'), 'global'],
      [{ kind: 'project', projectId: 'p1' } as const, path.join(repo, '.claude', 'skills'), 'demo']
    ] as const) {
      write(path.join(dir, 'create-adr', 'SKILL.md'), 'edited by hand')
      write(path.join(dir, 'create-adr', 'notes', 'mine.bin'), '\u0000ÿ bytes')
      const before = snapshot(dir)
      confirms = []
      confirmAnswer = false
      expect(await svc.install(rendererItem(), scope)).toBeNull()
      expect(confirms).toEqual([`Substituir create-adr em ${dest}? A versão atual vai para a Lixeira.`])
      expect(snapshot(dir)).toEqual(before)
    }
    expect(downloads).toEqual([])
    expect(trashed).toEqual([])
    expect(changed).toEqual([])

    // Confirming replaces it, the old folder going to the Trash.
    confirmAnswer = true
    expect(await svc.install(rendererItem(), { kind: 'global' })).toEqual({ name: 'create-adr', dest: 'global' })
    expect(trashed).toHaveLength(1)
    expect(fs.readFileSync(path.join(trashDir, `${path.basename(trashed[0])}-0`, 'SKILL.md'), 'utf8')).toBe('edited by hand')
    expect(fs.readdirSync(path.join(home, 'skills'))).toEqual(['create-adr'])
    expect(fs.readFileSync(path.join(home, 'skills', 'create-adr', 'SKILL.md'))).toEqual(fs.readFileSync(path.join(FIX, 'create-adr', 'SKILL.md')))
  })

  it("install takes the item from main's catalog by id", async () => {
    const svc = service()
    // The renderer's ref, name and source are ignored: only the id picks the item.
    const forged = rendererItem({
      name: 'pdf',
      source: 'github',
      ref: { repo: 'evil/repo', path: '../../x', files: ['SKILL.md', 'evil.sh'], commit: 'c', version: 'v' }
    })
    expect(await svc.install(forged, { kind: 'project', projectId: 'p1' })).toEqual({ name: 'create-adr', dest: 'demo' })
    expect(confirms).toEqual([])
    expect(downloads.sort()).toEqual([`${TL_BASE}/README.md`, `${TL_BASE}/SKILL.md`])
    const dir = path.join(repo, '.claude', 'skills')
    expect(fs.readdirSync(dir)).toEqual(['create-adr'])
    expect(fs.readdirSync(path.join(dir, 'create-adr')).sort()).toEqual(['.iaide-source.json', 'README.md', 'SKILL.md'])
    const meta = JSON.parse(fs.readFileSync(path.join(dir, 'create-adr', '.iaide-source.json'), 'utf8'))
    expect(meta).toMatchObject({ source: 'techleads', itemId: 'techleads:create-adr', repo: 'tech-leads-club/agent-skills', version: ADR_HASH })
    expect(changed).toEqual([{ scope: 'project', root: repo }])

    // An id main's catalog does not have installs nothing.
    await expect(svc.install(rendererItem({ id: 'techleads:not-there' }), { kind: 'global' })).rejects.toThrow('A pasta não contém SKILL.md')
    await expect(svc.install({ ...rendererItem(), id: 42 } as unknown as MarketItem, { kind: 'global' })).rejects.toThrow('A pasta não contém SKILL.md')
    expect(fs.existsSync(path.join(home, 'skills'))).toBe(false)
    // An unknown project is refused before the catalog is read.
    await expect(svc.install(rendererItem(), { kind: 'project', projectId: 'nope' })).rejects.toThrow('Projeto não encontrado')
  })

  it('techleads skill without contentHash is refused', async () => {
    const reg = JSON.parse(routes.get(TECHLEADS_REGISTRY)!)
    for (const s of reg.skills) if (s.name === 'create-adr') delete s.contentHash
    routes.set(TECHLEADS_REGISTRY, JSON.stringify(reg))
    // The renderer still sends the right hash: main does not take it.
    await expect(service().install(rendererItem(), { kind: 'global' })).rejects.toThrow('Conteúdo não confere com o registry')
    expect(fs.existsSync(path.join(home, 'skills'))).toBe(false)

    for (const s of reg.skills) if (s.name === 'create-adr') s.contentHash = ''
    routes.set(TECHLEADS_REGISTRY, JSON.stringify(reg))
    await expect(service().install(rendererItem(), { kind: 'global' })).rejects.toThrow('Conteúdo não confere com o registry')
    expect(fs.existsSync(path.join(home, 'skills'))).toBe(false)
  })
})

describe('SkillsService updates', () => {
  it('update check skips a repo that is not owner/repo', async () => {
    const bad = ['../../user/keys?x=', 'o/r/../../x', 'o', '', 'o/r?a=b']
    const fetched: { url: string; headers: Record<string, string> }[] = []
    const catalog = new MarketCatalog({
      fetch: async (url, init) => {
        fetched.push({ url, headers: init?.headers ?? {} })
        return { ok: true, status: 200, text: async () => '{"sha":"c"}' }
      },
      cache: { get: () => undefined, set: () => undefined },
      now: () => 0,
      token: async () => 'gho_secret'
    })
    for (const repo of bad) {
      for (const source of ['github', 'skillssh'] as const) {
        const meta = { source, itemId: `github:${repo}:skills/x`, repo, path: 'skills/x', version: 'v1', installedAt: '2026-11-04T00:00:00.000Z' }
        expect(await catalog.remoteVersion(meta)).toBeNull()
      }
    }
    expect(fetched).toEqual([])

    // The same file on disk is not read as source meta, so the Skills tab checks nothing for it.
    const svc = service()
    for (const [i, repo] of bad.entries()) {
      write(path.join(wt, '.claude', 'skills', `s${i}`, 'SKILL.md'), 'x')
      write(
        path.join(wt, '.claude', 'skills', `s${i}`, '.iaide-source.json'),
        JSON.stringify({ source: 'github', itemId: 'github:o/r:x', repo, path: 'x', version: 'v1', installedAt: '2026-11-04T00:00:00.000Z' })
      )
    }
    expect(await svc.updates(wt)).toEqual([])
    await expect(svc.update(wt, 'project', 's0')).rejects.toThrow('Skill sem .iaide-source.json')
    expect(downloads).toEqual([])
  })
})

describe('SkillsService limits', () => {
  it('github sizes refuse an oversized skill before any download', async () => {
    const API = 'https://api.github.com/repos'
    const RAW = 'https://raw.githubusercontent.com'
    const serve = (repo: string, files: { path: string; size: number }[]): void => {
      routes.set(`${API}/${repo}/commits/HEAD`, JSON.stringify({ sha: 'c1', commit: { tree: { sha: 't0' } } }))
      routes.set(
        `${API}/${repo}/git/trees/c1?recursive=1`,
        JSON.stringify({
          sha: 'c1',
          tree: [{ path: 'skills/big', type: 'tree', sha: 'tb' }, ...files.map((f) => ({ path: `skills/big/${f.path}`, type: 'blob', sha: 'b', size: f.size }))]
        })
      )
      routes.set(`${RAW}/${repo}/c1/skills/big/SKILL.md`, '---\nname: big\ndescription: Big\n---\n')
    }
    const MB = 1024 * 1024
    // One file over 1 MB, and files of 1 MB each adding past 5 MB.
    serve('o/onefile', [
      { path: 'SKILL.md', size: 40 },
      { path: 'data.bin', size: MB + 1 }
    ])
    serve('o/total', [{ path: 'SKILL.md', size: 40 }, ...['a', 'b', 'c', 'd', 'e'].map((n) => ({ path: `${n}.bin`, size: MB }))])
    const svc = service()
    for (const repo of ['o/onefile', 'o/total']) {
      await expect(svc.install(rendererItem({ id: `github:${repo}:skills/big` }), { kind: 'global' })).rejects.toThrow('Skill grande demais')
    }
    expect(downloads).toEqual([])
    expect(fs.existsSync(path.join(home, 'skills'))).toBe(false)
  })
})
