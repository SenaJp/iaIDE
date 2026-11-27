import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { HookBridge, lastToolAfter, rebindsTab, stateFor, type HookEvent } from '../src/main/services/hookBridge'
import type { LiveStatus } from '../src/shared/types'

describe('stateFor', () => {
  it('idle_prompt keeps the previous state', () => {
    expect(stateFor('Notification', 'idle', 'idle_prompt')).toBe('idle')
    expect(stateFor('Notification', 'running', 'idle_prompt')).toBe('running')
    expect(stateFor('Notification', undefined, 'idle_prompt')).toBe('idle')
  })

  it('notification without type is waiting', () => {
    expect(stateFor('Notification', 'idle')).toBe('waiting')
    expect(stateFor('Notification', 'running', null)).toBe('waiting')
    expect(stateFor('Notification', 'idle', 'permission_prompt')).toBe('waiting')
  })

  it('question tools wait for the user', () => {
    expect(stateFor('PreToolUse', 'running', null, 'AskUserQuestion')).toBe('waiting')
    expect(stateFor('PreToolUse', 'running', null, 'ExitPlanMode')).toBe('waiting')
  })

  it('other tools keep running', () => {
    expect(stateFor('PreToolUse', 'idle', null, 'Bash')).toBe('running')
    expect(stateFor('PreToolUse', 'waiting', null, null)).toBe('running')
  })

  it('answering the question resumes running', () => {
    expect(stateFor('PostToolUse', 'waiting', null, 'AskUserQuestion')).toBe('running')
    expect(stateFor('PostToolUse', 'waiting', null, 'ExitPlanMode')).toBe('running')
  })

  it('answered question leaves no tool name', () => {
    expect(lastToolAfter({ event: 'PostToolUse', toolName: 'AskUserQuestion' }, 'AskUserQuestion')).toBeNull()
    expect(lastToolAfter({ event: 'PostToolUse', toolName: 'ExitPlanMode' }, 'ExitPlanMode')).toBeNull()
    expect(lastToolAfter({ event: 'PostToolUse', toolName: 'Bash' }, 'Bash')).toBe('Bash')
    expect(lastToolAfter({ event: 'PreToolUse', toolName: 'Edit' }, 'Bash')).toBe('Edit')
    expect(lastToolAfter({ event: 'Stop', toolName: null }, 'Edit')).toBe('Edit')
  })

  it('SubagentStop keeps the previous state', () => {
    // Claude's prompt suggestion runs as a forked agent: its SubagentStop comes after the turn's Stop.
    expect(stateFor('SubagentStop', 'idle')).toBe('idle')
    expect(stateFor('SubagentStop', 'running')).toBe('running')
    expect(stateFor('SubagentStop', 'waiting')).toBe('waiting')
    expect(stateFor('SubagentStop', undefined)).toBe('idle')
  })

  it('idle_prompt keeps a question waiting', () => {
    expect(stateFor('Notification', 'waiting', 'idle_prompt')).toBe('waiting')
  })
})

describe('rebindsTab', () => {
  it('rebinds a tab only on clear or resume', () => {
    // The tab's own claude switching chats.
    expect(rebindsTab({ event: 'SessionStart', source: 'clear' })).toBe(true)
    expect(rebindsTab({ event: 'SessionStart', source: 'resume' })).toBe(true)
    // A child claude starting with the tab's IAIDE_PTY_ID, or a compaction: the tab keeps its chat.
    expect(rebindsTab({ event: 'SessionStart', source: 'startup' })).toBe(false)
    expect(rebindsTab({ event: 'SessionStart', source: 'compact' })).toBe(false)
    expect(rebindsTab({ event: 'SessionStart', source: null })).toBe(false)
    for (const event of ['UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'Notification', 'SubagentStop', 'Stop', 'SessionEnd']) {
      expect(rebindsTab({ event, source: null })).toBe(false)
      expect(rebindsTab({ event, source: 'clear' })).toBe(false)
    }
  })
})

describe('HookBridge', () => {
  let dir: string
  let bridge: HookBridge
  const got: { ev: HookEvent; status: LiveStatus }[] = []

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iaide-hooks-'))
    got.length = 0
    bridge = new HookBridge(path.join(dir, 'hook-settings.json'), (ev, status) => got.push({ ev, status }))
    await bridge.start()
  })
  afterEach(() => {
    bridge.stop()
    fs.rmSync(dir, { recursive: true, force: true })
  })

  async function post(body: Record<string, unknown>): Promise<void> {
    const settings = JSON.parse(fs.readFileSync(path.join(dir, 'hook-settings.json'), 'utf8'))
    const url = /'(http:\/\/127\.0\.0\.1:\d+\/hook\?t=[0-9a-f]+)'/.exec(settings.hooks.Stop[0].hooks[0].command)![1]
    const n = got.length
    await fetch(url, { method: 'POST', body: JSON.stringify(body) })
    while (got.length === n) await new Promise((r) => setTimeout(r, 5))
  }

  it('idle_prompt keeps the previous state: an unread Stop stays the last event', async () => {
    await post({ session_id: 's1', cwd: '/repo', hook_event_name: 'Stop' })
    const stop = bridge.live.get('s1')!
    await new Promise((r) => setTimeout(r, 5))
    await post({ session_id: 's1', cwd: '/repo', hook_event_name: 'Notification', notification_type: 'idle_prompt', message: 'Claude is waiting for your input' })
    expect(got[1].ev.notificationType).toBe('idle_prompt')
    expect(bridge.live.get('s1')).toEqual(stop)
  })

  it('SubagentStop after a Stop keeps the turn finished and unread', async () => {
    await post({ session_id: 's1', cwd: '/repo', hook_event_name: 'PreToolUse', tool_name: 'Bash' })
    await post({ session_id: 's1', cwd: '/repo', hook_event_name: 'Stop' })
    const stop = bridge.live.get('s1')!
    await new Promise((r) => setTimeout(r, 5))
    await post({ session_id: 's1', cwd: '/repo', hook_event_name: 'SubagentStop' })
    expect(bridge.live.get('s1')).toEqual(stop)
    expect(stop).toMatchObject({ state: 'idle', lastEvent: 'Stop' })
  })

  it('notification without type is waiting on the bridge', async () => {
    await post({ session_id: 's1', cwd: '/repo', hook_event_name: 'Stop' })
    await post({ session_id: 's1', cwd: '/repo', hook_event_name: 'Notification', message: 'Claude needs your permission' })
    expect(got[1].ev.notificationType).toBeNull()
    expect(bridge.live.get('s1')).toMatchObject({ state: 'waiting', lastEvent: 'Notification' })
  })
})
