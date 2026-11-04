import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { SkillInstaller, readBodyLimited, type ResolvedSkill } from '../src/main/services/skillInstaller'
import type { InstallScope } from '../src/shared/skillsMarket'

let tmp: string
let home: string
let repo: string
let trashDir: string
let remote: Map<string, Uint8Array>
let trashed: string[]

const enc = (s: string) => new TextEncoder().encode(s)
const FIX = path.join(__dirname, 'fixtures', 'skills-market', 'create-adr')

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'iaide-skills-')))
  home = path.join(tmp, 'claude')
  repo = path.join(tmp, 'repo')
  trashDir = path.join(tmp, 'Trash')
  for (const d of [home, repo, trashDir]) fs.mkdirSync(d)
  remote = new Map()
  trashed = []
})

afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }))

const installer = (over: Partial<ConstructorParameters<typeof SkillInstaller>[0]> = {}) =>
  new SkillInstaller({
    claudeHome: home,
    repoPathOf: (id) => (id === 'p1' ? repo : id === 'gone' ? path.join(tmp, 'deleted') : null),
    download: async (url) => {
      const b = remote.get(url)
      if (!b) throw new Error(`404 ${url}`)
      return b
    },
    trash: async (p) => {
      const to = path.join(trashDir, `${path.basename(p)}-${trashed.length}`)
      fs.renameSync(p, to)
      trashed.push(to)
    },
    now: () => new Date('2026-11-04T12:00:00.000Z'),
    ...over
  })

/** A skill whose files are served by the fake download. */
function skill(name: string, files: Record<string, string>, version = 'v1'): ResolvedSkill {
  const list = Object.entries(files).map(([p, text]) => {
    const url = `https://raw.example/${version}/${name}/${p}`
    remote.set(url, enc(text))
    return { path: p, url }
  })
  return { name, meta: { source: 'github', itemId: `github:o/r:skills/${name}`, repo: 'o/r', path: `skills/${name}`, version }, files: list }
}

/** Every file under `dir` with its text, for before/after comparisons. */
function snapshot(dir: string): Record<string, string> {
  const out: Record<string, string> = {}
  if (!fs.existsSync(dir)) return out
  for (const e of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
    const full = path.join(e.parentPath, e.name)
    out[path.relative(dir, full) + (e.isDirectory() ? '/' : '')] = e.isDirectory() ? '' : fs.readFileSync(full, 'utf8')
  }
  return out
}

const read = (...p: string[]) => fs.readFileSync(path.join(...p), 'utf8')

describe('SkillInstaller scope', () => {
  it('global scope resolves to claudeHome/skills', () => {
    expect(installer().skillsDirFor({ kind: 'global' })).toBe(path.join(home, 'skills'))
  })

  it('project scope resolves to repoPath', async () => {
    const ins = installer()
    const dir = ins.skillsDirFor({ kind: 'project', projectId: 'p1' })
    expect(dir).toBe(path.join(repo, '.claude', 'skills'))
    await ins.install(skill('deploy', { 'SKILL.md': '# deploy' }), dir, { replace: false })
    expect(read(repo, '.claude', 'skills', 'deploy', 'SKILL.md')).toBe('# deploy')
  })

  it('missing project refused', () => {
    expect(() => installer().skillsDirFor({ kind: 'project', projectId: 'unknown' })).toThrow('Projeto não encontrado')
    expect(() => installer().skillsDirFor({ kind: 'project', projectId: 'gone' })).toThrow('Projeto não encontrado')
  })

  it('scope resolves only through project id', () => {
    const evil = path.join(tmp, 'evil')
    const withPath = { kind: 'project', projectId: 'p1', repoPath: evil, path: evil } as unknown as InstallScope
    expect(installer().skillsDirFor(withPath)).toBe(path.join(repo, '.claude', 'skills'))
    expect(() => installer().skillsDirFor({ kind: 'path', path: evil } as unknown as InstallScope)).toThrow('Projeto não encontrado')
    expect(() => installer().skillsDirFor({ kind: 'project', projectId: evil } as InstallScope)).toThrow('Projeto não encontrado')
  })
})

describe('SkillInstaller install', () => {
  it('global install writes every file', async () => {
    const ins = installer()
    const dir = ins.skillsDirFor({ kind: 'global' })
    const res = await ins.install(skill('pdf', { 'SKILL.md': '---\nname: pdf\n---\n', 'references/forms.md': 'forms', 'scripts/a/b.py': 'print(1)' }), dir, {
      replace: false
    })
    expect(res.dir).toBe(path.join(home, 'skills', 'pdf'))
    expect(snapshot(path.join(home, 'skills'))).toEqual({
      'pdf/': '',
      'pdf/SKILL.md': '---\nname: pdf\n---\n',
      'pdf/references/': '',
      'pdf/references/forms.md': 'forms',
      'pdf/scripts/': '',
      'pdf/scripts/a/': '',
      'pdf/scripts/a/b.py': 'print(1)',
      'pdf/.iaide-source.json': read(home, 'skills', 'pdf', '.iaide-source.json')
    })
  })

  it('writes iaide-source.json', async () => {
    const ins = installer()
    await ins.install(skill('pdf', { 'SKILL.md': 'x' }, 'tree123'), ins.skillsDirFor({ kind: 'global' }), { replace: false })
    const meta = JSON.parse(read(home, 'skills', 'pdf', '.iaide-source.json'))
    expect(meta).toEqual({
      source: 'github',
      itemId: 'github:o/r:skills/pdf',
      repo: 'o/r',
      path: 'skills/pdf',
      version: 'tree123',
      installedAt: '2026-11-04T12:00:00.000Z'
    })
    expect(ins.sourceMeta(path.join(home, 'skills'), 'pdf')).toEqual(meta)
  })

  it('installedNames needs SKILL.md', async () => {
    const dir = path.join(home, 'skills')
    fs.mkdirSync(path.join(dir, 'empty'), { recursive: true })
    fs.mkdirSync(path.join(dir, 'real'))
    fs.writeFileSync(path.join(dir, 'real', 'SKILL.md'), 'x')
    fs.mkdirSync(path.join(dir, 'notes'))
    fs.writeFileSync(path.join(dir, 'notes', 'README.md'), 'x')
    expect([...installer().installedNames(dir)]).toEqual(['real'])
    expect([...installer().installedNames(path.join(tmp, 'nope', 'skills'))]).toEqual([])
  })

  it('readSkillMd returns the file text', async () => {
    const ins = installer()
    const dir = ins.skillsDirFor({ kind: 'global' })
    await ins.install(skill('pdf', { 'SKILL.md': '# PDF\nconteúdo' }), dir, { replace: false })
    expect(ins.readSkillMd(dir, 'pdf')).toBe('# PDF\nconteúdo')
    expect(() => ins.readSkillMd(dir, '../pdf')).toThrow('Nome de skill inválido')
  })

  it('existing folder untouched without replace', async () => {
    const ins = installer()
    const dir = ins.skillsDirFor({ kind: 'global' })
    fs.mkdirSync(path.join(dir, 'pdf'), { recursive: true })
    fs.writeFileSync(path.join(dir, 'pdf', 'SKILL.md'), 'edited by hand')
    const before = snapshot(dir)
    await expect(ins.install(skill('pdf', { 'SKILL.md': 'new' }), dir, { replace: false })).rejects.toThrow('pdf já está instalada')
    expect(snapshot(dir)).toEqual(before)
    expect(trashed).toEqual([])
  })

  it('reinstall trashes the existing folder', async () => {
    const ins = installer()
    const dir = ins.skillsDirFor({ kind: 'global' })
    fs.mkdirSync(path.join(dir, 'pdf'), { recursive: true })
    fs.writeFileSync(path.join(dir, 'pdf', 'SKILL.md'), 'edited by hand')
    await ins.install(skill('pdf', { 'SKILL.md': 'fresh' }), dir, { replace: true })
    expect(read(dir, 'pdf', 'SKILL.md')).toBe('fresh')
    expect(trashed).toHaveLength(1)
    expect(read(trashed[0], 'SKILL.md')).toBe('edited by hand')
    expect(fs.readdirSync(dir)).toEqual(['pdf'])
  })

  it('update replaces folder and meta', async () => {
    const ins = installer()
    const dir = ins.skillsDirFor({ kind: 'project', projectId: 'p1' })
    await ins.install(skill('pdf', { 'SKILL.md': 'v1 text', 'old.md': 'gone in v2' }, 'v1'), dir, { replace: false })
    await ins.install(skill('pdf', { 'SKILL.md': 'v2 text' }, 'v2'), dir, { replace: true })
    expect(read(dir, 'pdf', 'SKILL.md')).toBe('v2 text')
    expect(fs.existsSync(path.join(dir, 'pdf', 'old.md'))).toBe(false)
    expect(ins.sourceMeta(dir, 'pdf')!.version).toBe('v2')
    expect(read(trashed[0], 'SKILL.md')).toBe('v1 text')
    expect(JSON.parse(read(trashed[0], '.iaide-source.json')).version).toBe('v1')
  })

  it('download timeout message', async () => {
    const ins = installer({ timeoutMs: 30, download: (url) => (url.endsWith('slow.md') ? new Promise(() => {}) : Promise.resolve(enc('x'))) })
    const dir = ins.skillsDirFor({ kind: 'global' })
    const s = skill('pdf', { 'SKILL.md': 'x', 'refs/slow.md': 'y' })
    await expect(ins.install(s, dir, { replace: false })).rejects.toThrow('Tempo esgotado ao baixar refs/slow.md')
    expect(fs.existsSync(dir)).toBe(false)
  })

  it('download honours the abort signal', async () => {
    let aborted = false
    const ins = installer({
      timeoutMs: 20,
      download: (_url, signal) =>
        new Promise((_, reject) =>
          signal.addEventListener('abort', () => {
            aborted = true
            reject(new Error('aborted'))
          })
        )
    })
    await expect(ins.install(skill('pdf', { 'SKILL.md': 'x' }), path.join(home, 'skills'), { replace: false })).rejects.toThrow(
      'Tempo esgotado ao baixar SKILL.md'
    )
    expect(aborted).toBe(true)
  })

  it('refuses folder without SKILL.md', async () => {
    const dir = path.join(home, 'skills')
    await expect(installer().install(skill('pdf', { 'README.md': 'x', 'sub/SKILL.md': 'nested' }), dir, { replace: false })).rejects.toThrow(
      'A pasta não contém SKILL.md'
    )
    expect(fs.existsSync(dir)).toBe(false)
  })

  it('refuses invalid skill name', async () => {
    for (const name of ['PDF', '../pdf', 'a/b', '.hidden', '', 'x'.repeat(65)]) {
      await expect(installer().install(skill(name, { 'SKILL.md': 'x' }), path.join(home, 'skills'), { replace: false })).rejects.toThrow(
        'Nome de skill inválido'
      )
    }
    expect(fs.existsSync(path.join(home, 'skills'))).toBe(false)
  })

  it('refuses unsafe paths', async () => {
    for (const bad of ['/etc/passwd', '../escape.md', 'refs/../../x.md', 'C:\\x']) {
      const s = skill('pdf', { 'SKILL.md': 'x', [bad]: 'evil' })
      await expect(installer().install(s, path.join(home, 'skills'), { replace: false })).rejects.toThrow('Caminho inseguro na skill')
    }
    expect(fs.existsSync(path.join(home, 'skills'))).toBe(false)
    expect(fs.existsSync(path.join(home, 'escape.md'))).toBe(false)
  })

  it('refuses skills over the limits', async () => {
    const dir = path.join(home, 'skills')
    const many: Record<string, string> = { 'SKILL.md': 'x' }
    for (let i = 0; i < 200; i++) many[`f${i}.md`] = 'x'
    await expect(installer().install(skill('many', many), dir, { replace: false })).rejects.toThrow('Skill grande demais')
    const big = 'a'.repeat(1024 * 1024 + 1)
    await expect(installer().install(skill('big', { 'SKILL.md': 'x', 'big.txt': big }), dir, { replace: false })).rejects.toThrow('Skill grande demais')
    const mb = 'a'.repeat(1024 * 1024)
    const total = { 'SKILL.md': 'x', 'a.txt': mb, 'b.txt': mb, 'c.txt': mb, 'd.txt': mb, 'e.txt': mb }
    await expect(installer().install(skill('total', total), dir, { replace: false })).rejects.toThrow('Skill grande demais')
    expect(fs.existsSync(dir)).toBe(false)
  })

  it('refuses techleads hash mismatch', async () => {
    const files = ['README.md', 'SKILL.md'].map((p) => {
      const url = `https://raw.example/tl/${p}`
      remote.set(url, new Uint8Array(fs.readFileSync(path.join(FIX, p))))
      return { path: p, url }
    })
    const good: ResolvedSkill = {
      name: 'create-adr',
      meta: { source: 'techleads', itemId: 'techleads:create-adr', repo: 'tech-leads-club/agent-skills', path: '(creation)/create-adr', version: 'h' },
      files,
      contentHash: '47ec663c849e8c1620c6f33a7be0055acdcf838c27ab7c16f44260244b80195a'
    }
    const dir = path.join(home, 'skills')
    await expect(installer().install({ ...good, contentHash: 'f'.repeat(64) }, dir, { replace: false })).rejects.toThrow(
      'Conteúdo não confere com o registry'
    )
    expect(fs.existsSync(dir)).toBe(false)
    await installer().install(good, dir, { replace: false })
    expect(fs.readFileSync(path.join(dir, 'create-adr', 'SKILL.md'))).toEqual(fs.readFileSync(path.join(FIX, 'SKILL.md')))
  })

  it('failure leaves destination intact', async () => {
    const ins = installer()
    const dir = ins.skillsDirFor({ kind: 'global' })
    await ins.install(skill('pdf', { 'SKILL.md': 'v1' }, 'v1'), dir, { replace: false })
    const before = snapshot(dir)
    // A file missing upstream fails mid-download.
    const broken = skill('pdf', { 'SKILL.md': 'v2', 'refs/a.md': 'a' }, 'v2')
    remote.delete(broken.files[1].url)
    await expect(ins.install(broken, dir, { replace: true })).rejects.toThrow('404')
    expect(snapshot(dir)).toEqual(before)
    // The Trash refusing the old folder also leaves everything in place.
    const noTrash = installer({
      trash: async () => {
        throw new Error('trash failed')
      }
    })
    await expect(noTrash.install(skill('pdf', { 'SKILL.md': 'v3' }, 'v3'), dir, { replace: true })).rejects.toThrow('trash failed')
    expect(snapshot(dir)).toEqual(before)
    expect(trashed).toEqual([])
    // The swap failing after the old folder was moved aside puts the old folder back.
    let renames = 0
    const failSwap = installer({
      rename: (from, to) => {
        renames++
        if (renames === 2) throw new Error('rename failed')
        fs.renameSync(from, to)
      }
    })
    await expect(failSwap.install(skill('pdf', { 'SKILL.md': 'v4' }, 'v4'), dir, { replace: true })).rejects.toThrow('rename failed')
    expect(snapshot(dir)).toEqual(before)
    expect(trashed).toEqual([])
    // A first install into a project that fails while writing leaves no .claude/skills behind.
    const pdir = ins.skillsDirFor({ kind: 'project', projectId: 'p1' })
    const clash = skill('x', { 'SKILL.md': 'x', 'SKILL.md/inner.md': 'y' })
    await expect(ins.install(clash, pdir, { replace: false })).rejects.toThrow()
    expect(fs.readdirSync(repo)).toEqual([])
  })
})

describe('SkillInstaller remove', () => {
  it('remove sends the folder to the trash', async () => {
    const ins = installer()
    const dir = ins.skillsDirFor({ kind: 'project', projectId: 'p1' })
    await ins.install(skill('pdf', { 'SKILL.md': 'x' }), dir, { replace: false })
    await ins.remove(dir, 'pdf')
    expect(fs.existsSync(path.join(dir, 'pdf'))).toBe(false)
    expect(trashed).toHaveLength(1)
    expect(read(trashed[0], 'SKILL.md')).toBe('x')
    expect([...ins.installedNames(dir)]).toEqual([])
  })

  it('remove refuses outside skills', async () => {
    const ins = installer()
    const dir = path.join(home, 'skills')
    fs.mkdirSync(path.join(dir, 'notes'), { recursive: true })
    fs.writeFileSync(path.join(dir, 'notes', 'README.md'), 'not a skill')
    fs.mkdirSync(path.join(home, 'other', 'thing'), { recursive: true })
    fs.writeFileSync(path.join(home, 'other', 'thing', 'SKILL.md'), 'x')
    await expect(ins.remove(dir, 'notes')).rejects.toThrow('A pasta não contém SKILL.md')
    await expect(ins.remove(dir, '../other/thing')).rejects.toThrow('Nome de skill inválido')
    await expect(ins.remove(dir, '..')).rejects.toThrow('Nome de skill inválido')
    await expect(ins.remove(dir, '')).rejects.toThrow('Nome de skill inválido')
    await expect(ins.remove(path.join(home, 'other'), 'thing')).rejects.toThrow('Caminho inseguro na skill')
    expect(trashed).toEqual([])
    expect(fs.existsSync(path.join(home, 'other', 'thing', 'SKILL.md'))).toBe(true)
    expect(fs.existsSync(path.join(dir, 'notes', 'README.md'))).toBe(true)
  })
})

describe('SkillInstaller symlinks', () => {
  it('refuses symlinked skills dirs and skill folders', async () => {
    const outside = path.join(tmp, 'outside')
    const outsideSkills = path.join(outside, 'skills')
    fs.mkdirSync(path.join(outsideSkills, 'pdf'), { recursive: true })
    fs.writeFileSync(path.join(outsideSkills, 'pdf', 'SKILL.md'), 'outside pdf')
    const before = snapshot(outside)
    const ins = installer()
    const pdir = path.join(repo, '.claude', 'skills')
    const msg = 'Link simbólico no caminho da skill'

    // `<repo>/.claude/skills` is a link to a folder outside the project.
    fs.mkdirSync(path.join(repo, '.claude'))
    fs.symlinkSync(outsideSkills, pdir)
    await expect(ins.install(skill('deploy', { 'SKILL.md': 'x' }), pdir, { replace: false })).rejects.toThrow(msg)
    await expect(ins.install(skill('pdf', { 'SKILL.md': 'x' }), pdir, { replace: true })).rejects.toThrow(msg)
    await expect(ins.remove(pdir, 'pdf')).rejects.toThrow(msg)
    fs.rmSync(path.join(repo, '.claude'), { recursive: true })

    // `<repo>/.claude` is a link.
    fs.symlinkSync(outside, path.join(repo, '.claude'))
    await expect(ins.install(skill('deploy', { 'SKILL.md': 'x' }), pdir, { replace: false })).rejects.toThrow(msg)
    await expect(ins.remove(pdir, 'pdf')).rejects.toThrow(msg)
    fs.rmSync(path.join(repo, '.claude'))

    // The skill folder itself is a link.
    fs.mkdirSync(pdir, { recursive: true })
    fs.symlinkSync(path.join(outsideSkills, 'pdf'), path.join(pdir, 'pdf'))
    await expect(ins.install(skill('pdf', { 'SKILL.md': 'x' }), pdir, { replace: true })).rejects.toThrow(msg)
    await expect(ins.remove(pdir, 'pdf')).rejects.toThrow(msg)

    // `<claudeHome>/skills` is a link.
    fs.symlinkSync(outsideSkills, path.join(home, 'skills'))
    await expect(ins.install(skill('deploy', { 'SKILL.md': 'x' }), path.join(home, 'skills'), { replace: false })).rejects.toThrow(msg)
    await expect(ins.remove(path.join(home, 'skills'), 'pdf')).rejects.toThrow(msg)

    // A `skills/` dir that is neither `<claudeHome>/skills` nor `<dir>/.claude/skills`.
    await expect(ins.install(skill('deploy', { 'SKILL.md': 'x' }), path.join(tmp, 'elsewhere', 'skills'), { replace: false })).rejects.toThrow(
      'Caminho inseguro na skill'
    )

    expect(snapshot(outside)).toEqual(before)
    expect(trashed).toEqual([])
    expect(fs.existsSync(path.join(tmp, 'elsewhere'))).toBe(false)
  })
})

describe('readBodyLimited', () => {
  it('bounded reader stops past 1 MB', async () => {
    const chunk = new Uint8Array(256 * 1024).fill(7)
    let pulls = 0
    let cancelled = false
    const endless = new ReadableStream<Uint8Array>({
      pull: (ctl) => {
        pulls++
        ctl.enqueue(chunk)
      },
      cancel: () => {
        cancelled = true
      }
    })
    await expect(readBodyLimited({ body: endless, headers: new Headers() })).rejects.toThrow('Skill grande demais')
    expect(cancelled).toBe(true)
    // 1 MB is 4 chunks: the fifth passes the limit and nothing more is read.
    expect(pulls).toBeLessThanOrEqual(6)

    // A declared Content-Length over 1 MB is refused before reading the body.
    let read = false
    const declared = new ReadableStream<Uint8Array>({
      pull: (ctl) => {
        read = true
        ctl.close()
      }
    })
    await expect(readBodyLimited({ body: declared, headers: new Headers({ 'content-length': String(1024 * 1024 + 1) }) })).rejects.toThrow(
      'Skill grande demais'
    )
    expect(read).toBe(false)

    // Exactly 1 MB passes, byte for byte.
    const parts = [new Uint8Array(1024 * 1024 - 3).fill(1), new Uint8Array([2, 3, 4])]
    const ok = new ReadableStream<Uint8Array>({
      pull: (ctl) => {
        const p = parts.shift()
        if (p) ctl.enqueue(p)
        else ctl.close()
      }
    })
    const bytes = await readBodyLimited({ body: ok, headers: new Headers() })
    expect(bytes.byteLength).toBe(1024 * 1024)
    expect([...bytes.slice(-4)]).toEqual([1, 2, 3, 4])
    expect(await readBodyLimited({ body: null, headers: new Headers() })).toEqual(new Uint8Array())
  })
})
