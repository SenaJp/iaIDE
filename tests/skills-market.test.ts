import { describe, expect, it } from 'vitest'
import {
  MARKET_TABS,
  SKILL_LIMITS,
  SKM_ERR,
  SKM_MSG,
  checkLimits,
  frontmatterField,
  isCliId,
  isRepoSlug,
  isSafeRelPath,
  isSkillName
} from '../src/shared/skillsMarket'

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
