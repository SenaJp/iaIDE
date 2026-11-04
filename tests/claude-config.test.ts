import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readClaudeConfig } from '../src/main/services/claudeConfig'

let tmp: string
let home: string
let repo: string

const write = (file: string, text: string): void => {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, text)
}
const skillMd = (description: string) => `---\nname: x\ndescription: ${description}\n---\n# body\n`

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'iaide-cc-')))
  home = path.join(tmp, 'claude')
  repo = path.join(tmp, 'repo')
  fs.mkdirSync(repo)
})

afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }))

describe('readClaudeConfig skills', () => {
  it('lists global project and plugin skills', () => {
    write(path.join(home, 'skills', 'pdf', 'SKILL.md'), skillMd('Lê PDFs'))
    fs.mkdirSync(path.join(home, 'skills', 'no-skill-md'), { recursive: true })
    write(path.join(repo, '.claude', 'skills', 'deploy', 'SKILL.md'), skillMd('"Faz deploy"'))
    const on = path.join(tmp, 'plugins', 'fd')
    const off = path.join(tmp, 'plugins', 'off')
    write(path.join(on, 'skills', 'design', 'SKILL.md'), '---\ndescription: |\n  Linha um\n  linha dois\n---\n')
    write(path.join(off, 'skills', 'hidden', 'SKILL.md'), skillMd('off'))
    write(path.join(home, 'settings.json'), JSON.stringify({ enabledPlugins: { 'frontend-design@official': true, 'off@official': false } }))
    write(
      path.join(home, 'plugins', 'installed_plugins.json'),
      JSON.stringify({ plugins: { 'frontend-design@official': [{ installPath: on }], 'off@official': [{ installPath: off }] } })
    )

    const view = readClaudeConfig(home, path.join(tmp, '.claude.json'), repo)
    expect(view.skills.map(({ name, scope, description, plugin }) => ({ name, scope, description, plugin }))).toEqual([
      { name: 'pdf', scope: 'user', description: 'Lê PDFs', plugin: undefined },
      { name: 'deploy', scope: 'project', description: 'Faz deploy', plugin: undefined },
      { name: 'frontend-design:design', scope: 'plugin', description: 'Linha um linha dois', plugin: 'frontend-design@official' }
    ])
    expect(view.skills[0].path).toBe(path.join(home, 'skills', 'pdf', 'SKILL.md'))
    expect(view.skills[1].path).toBe(path.join(repo, '.claude', 'skills', 'deploy', 'SKILL.md'))
  })

  it('without a directory lists only global and plugin skills', () => {
    write(path.join(home, 'skills', 'pdf', 'SKILL.md'), skillMd('x'))
    write(path.join(repo, '.claude', 'skills', 'deploy', 'SKILL.md'), skillMd('y'))
    expect(readClaudeConfig(home, path.join(tmp, '.claude.json'), null).skills.map((s) => s.name)).toEqual(['pdf'])
  })

  it('enabledPlugins merge per plugin across settings files', () => {
    const dirs = ['a', 'b', 'c'].map((n) => path.join(tmp, 'plugins', n))
    dirs.forEach((d, i) => write(path.join(d, 'skills', `s${i}`, 'SKILL.md'), skillMd('x')))
    write(
      path.join(home, 'plugins', 'installed_plugins.json'),
      JSON.stringify({ plugins: { 'a@m': [{ installPath: dirs[0] }], 'b@m': [{ installPath: dirs[1] }], 'c@m': [{ installPath: dirs[2] }] } })
    )
    write(path.join(home, 'settings.json'), JSON.stringify({ enabledPlugins: { 'a@m': true, 'b@m': true } }))
    // What `claude plugin uninstall --scope project` leaves behind must not hide the user's plugins.
    write(path.join(repo, '.claude', 'settings.json'), JSON.stringify({ enabledPlugins: {} }))
    write(path.join(repo, '.claude', 'settings.local.json'), JSON.stringify({ enabledPlugins: { 'b@m': false, 'c@m': true } }))
    const view = readClaudeConfig(home, path.join(tmp, '.claude.json'), repo)
    expect(view.skills.filter((s) => s.scope === 'plugin').map((s) => s.name)).toEqual(['a:s0', 'c:s2'])
    expect(view.plugins).toEqual([
      { name: 'a@m', enabled: true },
      { name: 'b@m', enabled: false },
      { name: 'c@m', enabled: true }
    ])
  })
})
