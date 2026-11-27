import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import type { PtySpawnRequest } from '@shared/types'
import { claudeCommand } from '../src/main/services/pty'

/** The argv `claude` would receive: the command line run by a real shell with `claude` stubbed to print its arguments. */
function argv(req: Pick<PtySpawnRequest, 'mode' | 'prompt' | 'skipPermissions'>, settings: string | null = null): string[] {
  const cmd = claudeCommand(req, 'sid-1', settings)
  const out = execFileSync('/bin/sh', ['-c', `claude() { printf '%s\\0' "$@"; }; ${cmd}`], { encoding: 'utf8' })
  return out.split('\0').slice(0, -1)
}

describe('claude command', () => {
  it('prompt: a new chat gets the task prompt as its first message, after the options', () => {
    expect(argv({ mode: 'new', prompt: 'resuma o que subiu no ClickUp' }, '/tmp/hooks.json')).toEqual([
      '--session-id',
      'sid-1',
      '--settings',
      '/tmp/hooks.json',
      '--',
      'resuma o que subiu no ClickUp'
    ])
  })

  it('a new chat without a prompt starts empty, as before', () => {
    expect(argv({ mode: 'new' })).toEqual(['--session-id', 'sid-1'])
  })

  it('prompt quoting: quotes, $, backticks and newlines arrive exactly as typed', () => {
    const prompt = `Diga "oi" e 'tchau'\n$HOME \`whoami\` $(date) \\ -x`
    expect(argv({ mode: 'new', prompt }).at(-1)).toBe(prompt)
    expect(argv({ mode: 'new', prompt: '-p ataque' }).slice(-2)).toEqual(['--', '-p ataque'])
  })

  it('skip permissions on: the flag is passed', () => {
    expect(argv({ mode: 'new', prompt: 'x', skipPermissions: true })).toEqual(['--session-id', 'sid-1', '--dangerously-skip-permissions', '--', 'x'])
  })

  it('skip permissions off: the flag is absent', () => {
    expect(argv({ mode: 'new', prompt: 'x', skipPermissions: false })).not.toContain('--dangerously-skip-permissions')
    expect(argv({ mode: 'new', prompt: 'x' })).not.toContain('--dangerously-skip-permissions')
  })

  it('resume ignores prompt and skip permissions', () => {
    expect(argv({ mode: 'resume', prompt: 'x', skipPermissions: true })).toEqual(['--resume', 'sid-1'])
  })
})
