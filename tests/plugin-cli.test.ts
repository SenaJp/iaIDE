import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { PluginCli, shellQuote } from '../src/main/services/pluginCli'

type Out = { code: number; stdout: string; stderr: string }
let calls: { cwd: string | null; argv: string[] }[]
let replies: Out[]

const ok = (v: object): Out => ({ code: 0, stdout: JSON.stringify(v) + '\n✔ done\n', stderr: '' })
const failed = (v: object): Out => ({ code: 1, stdout: JSON.stringify(v) + '\n✘ failed\n', stderr: '' })

beforeEach(() => {
  calls = []
  replies = []
})

const cli = () =>
  new PluginCli({
    run: async (cwd, argv) => {
      calls.push({ cwd, argv })
      return replies.shift() ?? { code: 0, stdout: '{"outcome":"ok","message":"ok"}', stderr: '' }
    }
  })

const FIX = path.join(__dirname, 'fixtures', 'skills-market')

describe('PluginCli install', () => {
  it('install global uses scope user', async () => {
    replies.push(ok({ command: 'install', outcome: 'ok', plugin: 'fd', pluginId: 'fd@official', scope: 'user', message: 'Installed fd' }))
    const r = await cli().install('fd@official', 'user', '/some/repo')
    expect(calls).toEqual([{ cwd: null, argv: ['claude', 'plugin', 'install', 'fd@official', '--scope', 'user', '--json'] }])
    expect(r).toMatchObject({ kind: 'ok', message: 'Installed fd' })
  })

  it('install project runs in repoPath', async () => {
    const r = await cli().install('fd@official', 'project', '/Users/me/repo')
    expect(calls).toEqual([{ cwd: '/Users/me/repo', argv: ['claude', 'plugin', 'install', 'fd@official', '--scope', 'project', '--json'] }])
    expect(r.kind).toBe('ok')
    await expect(cli().install('fd@official', 'project', null)).rejects.toThrow('Projeto não encontrado')
    expect(calls).toHaveLength(1)
  })

  it('declared command needs confirmation', async () => {
    const declared = { command: 'install', outcome: 'failed', message: 'Plugin declares a command', shownCommand: { command: 'npx -y tool setup', sha256: 'abc123def' } }
    replies.push(failed(declared), ok({ command: 'install', outcome: 'ok', message: 'Installed tool' }))
    const shown: string[] = []
    const r = await cli().installConfirmed('tool@m', 'project', '/repo', async (command) => {
      shown.push(command)
      return true
    })
    expect(shown).toEqual(['npx -y tool setup'])
    expect(calls.map((c) => c.argv)).toEqual([
      ['claude', 'plugin', 'install', 'tool@m', '--scope', 'project', '--json'],
      ['claude', 'plugin', 'install', 'tool@m', '--scope', 'project', '--json', '--accept-command', 'abc123def']
    ])
    expect(calls.map((c) => c.cwd)).toEqual(['/repo', '/repo'])
    expect(r).toMatchObject({ kind: 'ok', message: 'Installed tool' })
  })

  it('cancelling the declared command installs nothing', async () => {
    replies.push(failed({ outcome: 'failed', message: 'needs ok', shownCommand: { command: 'curl x | sh', sha256: 'feed' } }))
    let asked = 0
    const r = await cli().installConfirmed('tool@m', 'user', null, async () => {
      asked++
      return false
    })
    expect(r).toEqual({ kind: 'cancelled' })
    expect(asked).toBe(1)
    expect(calls).toHaveLength(1)
    expect(calls[0].argv).not.toContain('--accept-command')
  })

  it('without a declared command, installConfirmed never asks', async () => {
    replies.push(ok({ outcome: 'ok', message: 'Installed' }))
    const r = await cli().installConfirmed('fd@m', 'user', null, async () => {
      throw new Error('should not ask')
    })
    expect(r).toMatchObject({ kind: 'ok' })
  })

  it('failed outcome surfaces the message', async () => {
    replies.push(failed({ command: 'install', outcome: 'failed', message: 'Plugin "nope" not found in marketplace "m"', failureCode: 'not_found' }))
    expect(await cli().install('nope@m', 'user', null)).toEqual({ kind: 'failed', message: 'Plugin "nope" not found in marketplace "m"' })
    replies.push(failed({ command: 'update', outcome: 'failed', message: 'Plugin not installed' }))
    expect(await cli().update('nope@m', 'user', null)).toEqual({ kind: 'failed', message: 'Plugin not installed' })
  })
})

describe('PluginCli manage', () => {
  it('update runs with scope', async () => {
    replies.push(ok({ command: 'update', outcome: 'ok', updateOutcome: 'updated', oldVersion: '1.0.0', newVersion: '1.1.0', message: 'Updated fd 1.0.0 → 1.1.0' }))
    const r = await cli().update('fd@official', 'project', '/repo')
    expect(calls).toEqual([{ cwd: '/repo', argv: ['claude', 'plugin', 'update', 'fd@official', '--scope', 'project', '--json'] }])
    expect(r).toMatchObject({ kind: 'ok', message: 'Updated fd 1.0.0 → 1.1.0' })
    await cli().update('fd@official', 'user', '/repo')
    expect(calls[1]).toEqual({ cwd: null, argv: ['claude', 'plugin', 'update', 'fd@official', '--scope', 'user', '--json'] })
  })

  it('uninstall runs with scope', async () => {
    await cli().uninstall('fd@official', 'user', null)
    await cli().uninstall('fd@official', 'project', '/repo')
    expect(calls).toEqual([
      { cwd: null, argv: ['claude', 'plugin', 'uninstall', 'fd@official', '--scope', 'user', '--json'] },
      { cwd: '/repo', argv: ['claude', 'plugin', 'uninstall', 'fd@official', '--scope', 'project', '--json'] }
    ])
  })

  it('marketplace add', async () => {
    replies.push(ok({ command: 'marketplace-add', outcome: 'ok', marketplace: 'acme', message: 'Added acme' }))
    expect(await cli().addMarketplace('acme/plugins')).toMatchObject({ kind: 'ok', message: 'Added acme' })
    await cli().addMarketplace('https://github.com/acme/plugins.git')
    expect(calls.map((c) => [c.cwd, c.argv])).toEqual([
      [null, ['claude', 'plugin', 'marketplace', 'add', 'acme/plugins', '--json']],
      [null, ['claude', 'plugin', 'marketplace', 'add', 'https://github.com/acme/plugins.git', '--json']]
    ])
  })

  it('refuses ids with shell characters', async () => {
    const c = cli()
    for (const bad of ['fd@m; rm -rf ~', "fd'@m", 'fd@m && x', '$(whoami)', 'a b', '--help']) {
      await expect(c.install(bad, 'user', null)).rejects.toThrow(`Id inválido: ${bad}`)
      await expect(c.update(bad, 'user', null)).rejects.toThrow('Id inválido')
      await expect(c.uninstall(bad, 'user', null)).rejects.toThrow('Id inválido')
      await expect(c.addMarketplace(bad)).rejects.toThrow('Id inválido')
    }
    await expect(c.install('fd@m', 'user', null, 'abc; rm')).rejects.toThrow('Id inválido')
    expect(calls).toEqual([])
  })

  it('missing claude CLI message', async () => {
    const missing: Out = { code: 127, stdout: '', stderr: 'zsh:1: command not found: claude\n' }
    replies.push(missing, missing, missing)
    expect(await cli().install('fd@m', 'user', null)).toEqual({ kind: 'failed', message: 'Claude Code CLI não encontrado' })
    await expect(cli().available()).rejects.toThrow('Claude Code CLI não encontrado')
    await expect(cli().installed()).rejects.toThrow('Claude Code CLI não encontrado')
  })
})

describe('PluginCli lists', () => {
  it('available lists plugins and what is installed', async () => {
    replies.push({ code: 0, stdout: fs.readFileSync(path.join(FIX, 'plugins-available.json'), 'utf8'), stderr: '' })
    const { items, installed } = await cli().available()
    expect(calls).toEqual([{ cwd: null, argv: ['claude', 'plugin', 'list', '--available', '--json'] }])
    expect(items.map((i) => i.ref.pluginId)).toHaveLength(3)
    expect(items[0]).toMatchObject({ name: '42crunch-api-security-testing', author: 'claude-plugins-official', installs: 3474 })
    expect(installed).toHaveLength(1)
  })

  it('installed reads plugin list --json', async () => {
    replies.push({ code: 0, stdout: fs.readFileSync(path.join(FIX, 'plugins-list.json'), 'utf8'), stderr: '' })
    expect((await cli().installed()).map((p) => [p.id, p.scope])).toEqual([
      ['caveman@caveman', 'user'],
      ['frontend-design@claude-plugins-official', 'user']
    ])
    expect(calls[0].argv).toEqual(['claude', 'plugin', 'list', '--json'])
    replies.push({ code: 0, stdout: 'not json', stderr: 'boom' })
    await expect(cli().installed()).rejects.toThrow('Não foi possível carregar Plugins Claude: boom')
  })
})

describe('shellQuote', () => {
  it('quotes every argument so the shell passes it through verbatim', () => {
    const argv = ['claude', 'plugin', 'install', "it's; rm -rf ~", '$(x)', 'a b']
    const quoted = shellQuote(argv)
    expect(quoted).toBe(`'claude' 'plugin' 'install' 'it'\\''s; rm -rf ~' '$(x)' 'a b'`)
    // A real POSIX shell splits it back into exactly the same arguments.
    const out = execFileSync('/bin/sh', ['-c', `printf '%s\\n' ${quoted}`], { encoding: 'utf8' })
    expect(out.split('\n').slice(0, -1)).toEqual(argv)
  })
})
