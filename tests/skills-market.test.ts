import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  type Hasher,
  type MarketItem,
  type SkillLike,
  type SkillSourceMeta,
  addRepo,
  categoriesOf,
  filterItems,
  groupSkills,
  installAction,
  installTargets,
  installedLabels,
  pluginInstalledLabels,
  removeRepo,
  skillActions,
  skillBadge,
  skillsShPrompt,
  updateAvailable,
  MARKET_TABS,
  SKILL_LIMITS,
  SKM_ERR,
  SKM_MSG,
  checkLimits,
  frontmatterField,
  isCliId,
  isRepoSlug,
  isSafeRelPath,
  isSkillName,
  parseCliResult,
  parseGithubTree,
  parsePluginsAvailable,
  parsePluginsInstalled,
  parseSkillsSh,
  parseTechLeads,
  techLeadsHash
} from '../src/shared/skillsMarket'
import { DEFAULT_PREFERENCES, withDefaults } from '../src/shared/preferences'
import type { Preferences } from '../src/shared/types'

const FIX = path.join(__dirname, 'fixtures', 'skills-market')
const fixture = (name: string) => JSON.parse(fs.readFileSync(path.join(FIX, name), 'utf8'))
const sha256 = (): Hasher => {
  const h = createHash('sha256')
  return { update: (d) => h.update(d), digest: () => h.digest('hex') }
}

describe('marketplace tabs', () => {
  it('market tabs in order', () => {
    expect(MARKET_TABS.map((t) => t.label)).toEqual(['Plugins Claude', 'Tech Leads', 'skills.sh', 'GitHub'])
    expect(MARKET_TABS.map((t) => t.source)).toEqual(['plugins', 'techleads', 'skillssh', 'github'])
  })
})

describe('messages', () => {
  it('copies the spec texts', () => {
    expect(SKM_ERR.load('Tech Leads', 'HTTP 500')).toBe('Não foi possível carregar Tech Leads: HTTP 500')
    expect(SKM_ERR.rateLimit).toBe('Limite da API do GitHub atingido. Tente mais tarde ou rode `gh auth login`.')
    expect(SKM_ERR.timeout('SKILL.md')).toBe('Tempo esgotado ao baixar SKILL.md')
    expect(SKM_ERR.noSkillMd).toBe('A pasta não contém SKILL.md')
    expect(SKM_ERR.name).toBe('Nome de skill inválido')
    expect(SKM_ERR.unsafePath).toBe('Caminho inseguro na skill')
    expect(SKM_ERR.tooBig).toBe('Skill grande demais')
    expect(SKM_ERR.hash).toBe('Conteúdo não confere com o registry')
    expect(SKM_ERR.noProject).toBe('Projeto não encontrado')
    expect(SKM_ERR.noCli).toBe('Claude Code CLI não encontrado')
    expect(SKM_ERR.repoFormat).toBe('Use o formato owner/repo')
    expect(SKM_ERR.noSkills('a/b')).toBe('Nenhuma skill encontrada em a/b')
    expect(SKM_MSG.available).toBe('Disponível nas próximas sessões do Claude')
    expect(SKM_MSG.typeMore).toBe('Digite ao menos 2 caracteres para buscar')
    expect(SKM_MSG.installing).toBe('Instalando…')
    expect(SKM_MSG.noSkill).toBe('Nenhuma skill')
    expect(SKM_MSG.updateAvailable).toBe('Atualização disponível')
    expect(SKM_MSG.removeConfirm('pdf')).toBe('Mover pdf para a Lixeira?')
    expect(SKM_MSG.replaceConfirm('pdf', 'global')).toBe('Substituir pdf em global? A versão atual vai para a Lixeira.')
    expect(SKM_MSG.pluginPart('superpowers')).toBe('Parte do plugin superpowers')
  })
})

describe('validators', () => {
  it('skill names follow ^[a-z0-9][a-z0-9._-]*$ up to 64 characters', () => {
    for (const ok of ['pdf', 'web-accessibility', 'a', '0x', 'v1.2_beta', 'a'.repeat(64)]) expect(isSkillName(ok)).toBe(true)
    for (const bad of ['', 'PDF', 'Pdf', '-pdf', '.hidden', '_x', 'a b', 'a/b', '..', '../x', 'ação', 'a'.repeat(65)]) expect(isSkillName(bad)).toBe(false)
  })

  it('skill file paths must be relative and free of ..', () => {
    for (const ok of ['SKILL.md', 'references/WCAG.md', 'a/b/c.txt', '.gitignore']) expect(isSafeRelPath(ok)).toBe(true)
    for (const bad of ['', '/etc/passwd', '\\x', 'C:/x', 'c:\\x', '../x', 'a/../b', 'a/..', '..', 'a//b', './a', 'a\\b', 'a\0b'])
      expect(isSafeRelPath(bad)).toBe(false)
  })

  it('repo slugs are owner/repo with letters, digits, - _ .', () => {
    for (const ok of ['anthropics/skills', 'tech-leads-club/agent-skills', 'a_b/c.d', 'A1/B2']) expect(isRepoSlug(ok)).toBe(true)
    for (const bad of ['', 'anthropics', 'a/b/c', '/b', 'a/', 'a b/c', 'a/b;rm', 'https://github.com/a/b', '../b', 'a/..', 'a/.'])
      expect(isRepoSlug(bad)).toBe(false)
  })

  it('cli ids allow only ^[A-Za-z0-9._@/:+-]+$', () => {
    for (const ok of ['superpowers@claude-plugins-official', 'owner/repo', 'https://github.com/a/b.git', 'a+b']) expect(isCliId(ok)).toBe(true)
    for (const bad of ['', 'a;rm -rf ~', "a'b", 'a b', 'a$(x)', 'a`x`', 'a|b', 'a&b', 'a\nb', '--scope', '-x']) expect(isCliId(bad)).toBe(false)
  })

  it('limits refuse over 200 files, 1 MB per file or 5 MB total', () => {
    expect(SKILL_LIMITS).toEqual({ files: 200, fileBytes: 1024 * 1024, totalBytes: 5 * 1024 * 1024 })
    const f = (size: number) => ({ size })
    expect(checkLimits(Array.from({ length: 200 }, () => f(10)))).toBeNull()
    expect(checkLimits(Array.from({ length: 201 }, () => f(10)))).toBe('Skill grande demais')
    expect(checkLimits([f(1024 * 1024)])).toBeNull()
    expect(checkLimits([f(1024 * 1024 + 1)])).toBe('Skill grande demais')
    expect(checkLimits(Array.from({ length: 5 }, () => f(1024 * 1024)))).toBeNull()
    expect(checkLimits([...Array.from({ length: 5 }, () => f(1024 * 1024)), f(1)])).toBe('Skill grande demais')
  })
})

describe('frontmatterField', () => {
  it('reads plain, quoted and block scalar values', () => {
    const md = '---\nname: pdf\ndescription: "Read PDFs"\nlicense: MIT\n---\n# body\ndescription: not this'
    expect(frontmatterField(md, 'name')).toBe('pdf')
    expect(frontmatterField(md, 'description')).toBe('Read PDFs')
    expect(frontmatterField(md, 'missing')).toBe('')
    const block = '---\r\nname: x\r\ndescription: >-\r\n  first line\r\n  second line\r\nother: y\r\n---\r\n'
    expect(frontmatterField(block, 'description')).toBe('first line second line')
    expect(frontmatterField('# no frontmatter\ndescription: x', 'description')).toBe('')
  })
})

describe('source parsers', () => {
  it('techleads registry parses name description category', () => {
    const items = parseTechLeads(fixture('techleads-registry.json'))
    const adr = items.find((i) => i.name === 'create-adr')!
    expect(items).toHaveLength(4)
    expect(adr).toMatchObject({
      id: 'techleads:create-adr',
      source: 'techleads',
      kind: 'skill',
      category: 'Skill & Agent Creation',
      ref: {
        repo: 'tech-leads-club/agent-skills',
        path: '(creation)/create-adr',
        files: ['README.md', 'SKILL.md'],
        contentHash: '47ec663c849e8c1620c6f33a7be0055acdcf838c27ab7c16f44260244b80195a'
      }
    })
    expect(adr.description.length).toBeGreaterThan(20)
    expect(items.find((i) => i.name === 'best-practices')!.category).toBe('Quality')
    // A category key missing from `categories` still shows, as the key.
    expect(parseTechLeads({ skills: [{ name: 'x', path: '(y)/x', files: ['SKILL.md'], category: 'y' }] })[0].category).toBe('y')
  })

  it('techleads registry refuses a malformed body', () => {
    expect(() => parseTechLeads({ version: '1' })).toThrow()
    expect(() => parseTechLeads(null)).toThrow()
    expect(parseTechLeads({ skills: [{ description: 'no name' }, null] })).toEqual([])
  })

  it('skills.sh results sorted by installs', () => {
    const items = parseSkillsSh(fixture('skillssh-search.json'))
    expect(items.map((i) => i.installs)).toEqual([...items.map((i) => i.installs!)].sort((a, b) => b - a))
    expect(items[0]).toMatchObject({
      id: 'skillssh:designed-by-ai/skills/design-mobile-apps',
      source: 'skillssh',
      name: 'design-mobile-apps',
      author: 'designed-by-ai/skills',
      installs: 1215670,
      ref: { repo: 'designed-by-ai/skills', skillId: 'design-mobile-apps' }
    })
    expect(items.at(-1)!.installs).toBe(14)
  })

  it('skills.sh refuses an error or malformed body', () => {
    expect(() => parseSkillsSh({ error: 'Query must be at least 2 characters' })).toThrow('Query must be at least 2 characters')
    expect(() => parseSkillsSh({ query: 'x' })).toThrow()
  })

  it('github tree finds every folder with SKILL.md and its tree sha', () => {
    const dirs = parseGithubTree('anthropics/skills', fixture('github-tree.json'))
    expect(dirs.map((d) => [d.dir, d.name])).toEqual([
      ['skills/algorithmic-art', 'algorithmic-art'],
      ['skills/brand-guidelines', 'brand-guidelines'],
      ['template', 'template']
    ])
    const art = dirs[0]
    expect(art.version).toBe(fixture('github-tree.json').tree.find((e: { path: string }) => e.path === 'skills/algorithmic-art').sha)
    expect(art.files.map((f) => f.path).sort()).toEqual(['LICENSE.txt', 'SKILL.md', 'templates/generator_template.js', 'templates/viewer.html'])
    expect(art.files.find((f) => f.path === 'SKILL.md')!.size).toBe(19769)
  })

  it('github tree gives nested skills their own files and a root skill the root sha', () => {
    const tree = {
      sha: 'commit1',
      tree: [
        { path: 'SKILL.md', type: 'blob', sha: 'a', size: 5 },
        { path: 'notes.md', type: 'blob', sha: 'b', size: 6 },
        { path: 'sub', type: 'tree', sha: 'subtree' },
        { path: 'sub/SKILL.md', type: 'blob', sha: 'c', size: 7 },
        { path: 'sub/x.md', type: 'blob', sha: 'd', size: 8 }
      ]
    }
    const dirs = parseGithubTree('Owner/My-Skill', tree, 'roottree')
    expect(dirs).toEqual([
      { dir: '', name: 'my-skill', version: 'roottree', files: [{ path: 'SKILL.md', size: 5 }, { path: 'notes.md', size: 6 }] },
      { dir: 'sub', name: 'sub', version: 'subtree', files: [{ path: 'SKILL.md', size: 7 }, { path: 'x.md', size: 8 }] }
    ])
    expect(() => parseGithubTree('a/b', { message: 'Not Found' })).toThrow()
    expect(parseGithubTree('a/b', { sha: 'x', tree: [{ path: 'README.md', type: 'blob', sha: 'r' }] })).toEqual([])
  })

  it('plugins available parse', () => {
    const items = parsePluginsAvailable(fixture('plugins-available.json'))
    expect(items).toHaveLength(3)
    expect(items[0]).toMatchObject({
      id: 'plugins:42crunch-api-security-testing@claude-plugins-official',
      source: 'plugins',
      kind: 'plugin',
      name: '42crunch-api-security-testing',
      author: 'claude-plugins-official',
      category: 'claude-plugins-official',
      installs: 3474,
      ref: { pluginId: '42crunch-api-security-testing@claude-plugins-official' }
    })
    expect(items[0].description).toMatch(/^Automate API security/)
    expect(items[2].installs).toBeUndefined()
    expect(() => parsePluginsAvailable([])).toThrow()
  })

  it('plugins installed parse', () => {
    const list = parsePluginsInstalled(fixture('plugins-list.json'))
    expect(list[0]).toEqual({ id: 'caveman@caveman', version: '84cc3c14fa1e', scope: 'user', enabled: true })
    expect(parsePluginsInstalled({ installed: [{ id: 'a@m', version: '1', scope: 'project', enabled: true, projectPath: '/private/var/p' }] })).toEqual([
      { id: 'a@m', version: '1', scope: 'project', enabled: true, projectPath: '/private/var/p' }
    ])
    expect(() => parsePluginsInstalled({ nope: 1 })).toThrow()
  })

  it('cli result reads ok, failed, confirm and a missing CLI', () => {
    const ok = parseCliResult('{"command":"install","outcome":"ok","plugin":"a","pluginId":"a@m","scope":"user","message":"Installed a"}\n✔ Installed a\n')
    expect(ok).toMatchObject({ kind: 'ok', message: 'Installed a' })
    expect(parseCliResult('{"command":"install","outcome":"failed","message":"Plugin x not found","failureCode":"not_found"}\nerror')).toEqual({
      kind: 'failed',
      message: 'Plugin x not found'
    })
    expect(parseCliResult('{"command":"install","outcome":"failed","message":"needs ok","shownCommand":{"command":"npm i -g x","sha256":"abc123"}}')).toEqual({
      kind: 'confirm',
      command: 'npm i -g x',
      sha256: 'abc123',
      message: 'needs ok'
    })
    expect(parseCliResult('', 'zsh:1: command not found: claude')).toEqual({ kind: 'failed', message: 'Claude Code CLI não encontrado' })
    expect(parseCliResult('zsh: command not found: claude\n')).toEqual({ kind: 'failed', message: 'Claude Code CLI não encontrado' })
    expect(parseCliResult('garbage', 'boom')).toEqual({ kind: 'failed', message: 'boom' })
  })

  it('techleads hash matches registry algorithm', () => {
    const dir = path.join(FIX, 'create-adr')
    // Files given out of order: the hash sorts by path (README.md before SKILL.md).
    const files = ['SKILL.md', 'README.md'].map((p) => ({ path: p, bytes: new Uint8Array(fs.readFileSync(path.join(dir, p))) }))
    const registry = parseTechLeads(fixture('techleads-registry.json')).find((i) => i.name === 'create-adr')!
    expect(techLeadsHash(files, sha256)).toBe(registry.ref.contentHash)
    expect(techLeadsHash(files, sha256)).toBe('47ec663c849e8c1620c6f33a7be0055acdcf838c27ab7c16f44260244b80195a')
    const changed = [files[0], { path: 'README.md', bytes: new Uint8Array([...files[1].bytes, 10]) }]
    expect(techLeadsHash(changed, sha256)).not.toBe(registry.ref.contentHash)
  })
})

const item = (name: string, description: string, category?: string): MarketItem => ({
  id: `techleads:${name}`,
  source: 'techleads',
  kind: 'skill',
  name,
  description,
  category,
  ref: {}
})

describe('catalog display', () => {
  const items = [
    item('pdf-tools', 'Lê e gera PDFs', 'Documentos'),
    item('Acessibilidade', 'WCAG checks', 'Qualidade'),
    item('react', 'Boas práticas de React', 'Qualidade'),
    item('loose', 'No category')
  ]

  it('filter ignores case and accents', () => {
    expect(filterItems(items, 'ACESSIBILIDADE', null).map((i) => i.name)).toEqual(['Acessibilidade'])
    expect(filterItems(items, 'praticas', null).map((i) => i.name)).toEqual(['react'])
    expect(filterItems(items, 'Lê', null).map((i) => i.name)).toEqual(['pdf-tools'])
    expect(filterItems(items, 'le e gera', null).map((i) => i.name)).toEqual(['pdf-tools'])
    expect(filterItems(items, '  ', null)).toHaveLength(4)
    expect(filterItems(items, 'nothing-matches', null)).toEqual([])
  })

  it('filter by category', () => {
    expect(filterItems(items, '', 'Qualidade').map((i) => i.name)).toEqual(['Acessibilidade', 'react'])
    expect(filterItems(items, 'react', 'Qualidade').map((i) => i.name)).toEqual(['react'])
    expect(filterItems(items, 'pdf', 'Qualidade')).toEqual([])
    expect(categoriesOf(items)).toEqual(['Documentos', 'Qualidade'])
  })

  it('skills.sh asks for 2 characters', () => {
    expect(skillsShPrompt('')).toBe('Digite ao menos 2 caracteres para buscar')
    expect(skillsShPrompt('r')).toBe('Digite ao menos 2 caracteres para buscar')
    expect(skillsShPrompt(' r ')).toBe('Digite ao menos 2 caracteres para buscar')
    expect(skillsShPrompt('re')).toBeNull()
  })
})

describe('install target', () => {
  const projects = [
    { id: 'p1', name: 'iaIDE' },
    { id: 'p2', name: 'logzz' }
  ]

  it('install targets list global and every project', () => {
    const { options } = installTargets(projects)
    expect(options.map((o) => o.label)).toEqual(['Global', 'iaIDE', 'logzz'])
    expect(options.map((o) => o.scope)).toEqual([{ kind: 'global' }, { kind: 'project', projectId: 'p1' }, { kind: 'project', projectId: 'p2' }])
    expect(options.map((o) => o.dest)).toEqual(['global', 'iaIDE', 'logzz'])
  })

  it('install target preselects the open project', () => {
    expect(installTargets(projects, 'p2').selected).toEqual({ kind: 'project', projectId: 'p2' })
    expect(installTargets(projects, null).selected).toEqual({ kind: 'global' })
    expect(installTargets(projects, 'gone').selected).toEqual({ kind: 'global' })
  })

  it('installed labels name the destination', () => {
    expect(installedLabels(true, null)).toEqual(['Instalada (global)'])
    expect(installedLabels(false, 'iaIDE')).toEqual(['Instalada (iaIDE)'])
    expect(installedLabels(true, 'iaIDE')).toEqual(['Instalada (global)', 'Instalada (iaIDE)'])
    expect(installedLabels(false, null)).toEqual([])
  })

  it('reinstall action and prompt', () => {
    expect(installAction({ installed: false, installing: false, name: 'pdf', dest: 'global' })).toEqual({ label: 'Instalar', disabled: false, confirm: null })
    expect(installAction({ installed: true, installing: false, name: 'pdf', dest: 'iaIDE' })).toEqual({
      label: 'Reinstalar',
      disabled: false,
      confirm: 'Substituir pdf em iaIDE? A versão atual vai para a Lixeira.'
    })
    expect(installAction({ installed: true, installing: true, name: 'pdf', dest: 'iaIDE' })).toEqual({ label: 'Instalando…', disabled: true, confirm: null })
  })

  it('installed plugin label', () => {
    const installed = [
      { id: 'a@m', version: '1', scope: 'user' as const, enabled: true },
      { id: 'b@m', version: '1', scope: 'project' as const, enabled: true, projectPath: '/private/var/repo' },
      { id: 'b@m', version: '1', scope: 'project' as const, enabled: true, projectPath: '/private/var/other' }
    ]
    expect(pluginInstalledLabels('a@m', installed, null)).toEqual([{ scope: 'user', label: 'Instalado (global)' }])
    expect(pluginInstalledLabels('b@m', installed, '/private/var/repo')).toEqual([{ scope: 'project', label: 'Instalado (projeto)' }])
    // Same plugin in another project, or no project chosen: not installed here.
    expect(pluginInstalledLabels('b@m', installed, '/var/repo')).toEqual([])
    expect(pluginInstalledLabels('b@m', installed, null)).toEqual([])
    expect(pluginInstalledLabels('c@m', installed, '/private/var/repo')).toEqual([])
  })
})

const skill = (name: string, scope: SkillLike['scope'], description = '', plugin?: string): SkillLike => ({ name, scope, description, plugin })

describe('skills tab', () => {
  const skills = [
    skill('zeta', 'project', 'último'),
    skill('alpha', 'project', 'primeiro'),
    skill('mid', 'user', 'Ferramenta de PDF'),
    skill('fd:frontend-design', 'plugin', 'design', 'frontend-design@claude-plugins-official')
  ]

  it('skill groups in order with counts', () => {
    const groups = groupSkills(skills, '')
    expect(groups.map((g) => [g.title, g.count])).toEqual([
      ['Projeto', 2],
      ['Global', 1],
      ['Plugins', 1]
    ])
    expect(groups.map((g) => g.scope)).toEqual(['project', 'user', 'plugin'])
  })

  it('skills sorted by name', () => {
    expect(groupSkills(skills, '')[0].skills.map((s) => s.name)).toEqual(['alpha', 'zeta'])
    expect(groupSkills([skill('b', 'user'), skill('C', 'user'), skill('a', 'user')], '')[1].skills.map((s) => s.name)).toEqual(['a', 'b', 'C'])
  })

  it('group counts follow the search', () => {
    const groups = groupSkills(skills, 'ULTIMO')
    expect(groups.map((g) => g.count)).toEqual([1, 0, 0])
    expect(groups[0].skills.map((s) => s.name)).toEqual(['zeta'])
    expect(groupSkills(skills, 'pdf').map((g) => g.count)).toEqual([0, 1, 0])
  })

  it('empty group reads Nenhuma skill', () => {
    const groups = groupSkills([skill('a', 'project')], '')
    expect(groups.map((g) => g.empty)).toEqual([null, 'Nenhuma skill', 'Nenhuma skill'])
    expect(groupSkills(skills, 'nothing').every((g) => g.empty === 'Nenhuma skill')).toBe(true)
  })

  it('remove confirmation text', () => {
    expect(skillActions(skill('alpha', 'project'))).toEqual({ canRemove: true, note: null, removeConfirm: 'Mover alpha para a Lixeira?' })
    expect(skillActions(skill('mid', 'user')).removeConfirm).toBe('Mover mid para a Lixeira?')
  })

  it('plugin skills cannot be removed', () => {
    expect(skillActions(skills[3])).toEqual({ canRemove: false, note: 'Parte do plugin frontend-design@claude-plugins-official', removeConfirm: null })
    expect(skillActions(skill('fd:x', 'plugin')).note).toBe('Parte do plugin fd')
  })
})

describe('updates', () => {
  const meta = (version: string): SkillSourceMeta => ({
    source: 'techleads',
    itemId: 'techleads:pdf',
    repo: 'tech-leads-club/agent-skills',
    path: '(docs)/pdf',
    version,
    installedAt: '2026-11-04T00:00:00.000Z'
  })

  it('updateAvailable compares versions', () => {
    expect(updateAvailable(meta('v1'), 'v2')).toBe(true)
    expect(updateAvailable(meta('v1'), 'v1')).toBe(false)
    expect(updateAvailable(null, 'v2')).toBe(false)
  })

  it('newer remote shows Atualização disponível', () => {
    expect(skillBadge(meta('v1'), 'v2')).toEqual({ badge: 'Atualização disponível', action: 'Atualizar' })
    expect(skillBadge(meta('v1'), 'v1')).toBeNull()
  })

  it('unknown remote version shows no badge', () => {
    expect(skillBadge(meta('v1'), null)).toBeNull()
    expect(updateAvailable(meta('v1'), null)).toBe(false)
    expect(skillBadge(null, null)).toBeNull()
  })
})

describe('github repos', () => {
  it('addRepo stores the slug', () => {
    expect(addRepo(['anthropics/skills'], ' vercel-labs/agent-skills ')).toEqual({ ok: true, repos: ['anthropics/skills', 'vercel-labs/agent-skills'] })
    expect(addRepo(['anthropics/skills'], 'Anthropics/Skills')).toEqual({ ok: true, repos: ['anthropics/skills'] })
  })

  it('addRepo refuses bad format', () => {
    for (const bad of ['anthropics', 'a/b/c', 'https://github.com/a/b', 'a b/c', ''])
      expect(addRepo(['anthropics/skills'], bad)).toEqual({ ok: false, error: 'Use o formato owner/repo' })
  })

  it('removeRepo drops the slug', () => {
    expect(removeRepo(['anthropics/skills', 'a/b'], 'anthropics/skills')).toEqual(['a/b'])
    expect(removeRepo(['a/b'], 'x/y')).toEqual(['a/b'])
  })
})

describe('skillRepos preference', () => {
  it('stored prefs without skillRepos get anthropics/skills', () => {
    expect(DEFAULT_PREFERENCES.skillRepos).toEqual(['anthropics/skills'])
    expect(withDefaults(null).skillRepos).toEqual(['anthropics/skills'])
    expect(withDefaults({ theme: 'x' }).skillRepos).toEqual(['anthropics/skills'])
    expect(withDefaults({ skillRepos: 'anthropics/skills' } as unknown as Partial<Preferences>).skillRepos).toEqual(['anthropics/skills'])
  })

  it('invalid and repeated repos are dropped, an emptied list stays empty', () => {
    const stored = { skillRepos: ['a/b', 'bad', 'A/B', 7, 'c/d;rm', 'c/d'] } as unknown as Partial<Preferences>
    expect(withDefaults(stored).skillRepos).toEqual(['a/b', 'c/d'])
    expect(withDefaults({ skillRepos: [] }).skillRepos).toEqual([])
  })
})
