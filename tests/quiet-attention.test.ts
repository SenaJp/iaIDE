import { describe, expect, it } from 'vitest'
import { stateFor } from '../src/main/services/hookBridge'
import { pendingOf } from '../src/shared/attention'
import { type ChatEntry, chatCard } from '../src/shared/chats'
import type { LiveStatus } from '../src/shared/types'

const entry = (o: Partial<ChatEntry> = {}): ChatEntry => ({ sessionId: 's', title: 't', lastAt: 50, ptyId: 'p', pinned: false, indexed: true, pending: null, ...o })

describe('question in the sidebar', () => {
  it('question shows Aguardando você in amber', () => {
    for (const tool of ['AskUserQuestion', 'ExitPlanMode']) {
      const status: LiveStatus = { sessionId: 's', cwd: '/r', state: stateFor('PreToolUse', 'running', null, tool), lastEvent: 'PreToolUse', lastTool: tool, at: 100, wait: null, background: [] }
      const view = chatCard(entry({ pending: pendingOf(status, undefined) }), status, null, () => '')
      expect(view).toMatchObject({ status: 'Aguardando você', tone: 'wait', edge: 'wait' })
      expect(view.status).not.toContain(tool)
    }
  })
})
