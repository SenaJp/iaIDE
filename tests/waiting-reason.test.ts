import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { HookBridge, NEW_TURN, nextStatus, turnAfter, type HookEvent, type Turn } from '../src/main/services/hookBridge'
import { attentionBody, attentionKind, attentionOf, pendingOf } from '../src/shared/attention'
import { type ChatEntry, chatCard } from '../src/shared/chats'
import type { LiveStatus } from '../src/shared/types'
import { backgroundSuffix, liveLabel, notificationWait, textWait, toolWait, waitBody, waitLabel } from '../src/shared/waitReason'

describe('textWait', () => {
  it('C1 approval word with a request waits for approval', () => {
    expect(textWait('Spec escrito e validado.\n\nAprova o spec? Com o ok, escrevo as tasks. 🚀')).toEqual({ kind: 'spec' })
    expect(textWait('Pronto.\n\nPosso seguir com a implementação?')).toEqual({ kind: 'approval' })
    expect(textWait('Feito.\n\nAguardo teu ok para aprovar o merge.')).toEqual({ kind: 'approval' })
    expect(textWait('Plan ready. Do you approve? Let me know.')).toEqual({ kind: 'plan' })
    // Reported, not requested: a merge summary is not a wait.
    expect(textWait('Tudo verde.\n\nSpec aprovado e mergeado na main.')).toBeNull()
  })

  it('C2 trailing question waits for an answer', () => {
    expect(textWait('Fiz a mudança.\n\nQuer que eu faça o mesmo no outro arquivo?')).toEqual({ kind: 'answer' })
    expect(textWait('Duas opções:\n\n- A\n- B\n\n**Qual prefere?** 🤔')).toEqual({ kind: 'answer' })
    expect(textWait('Antes de seguir:\n1. Usa Postgres?\n2. Mantém a API antiga')).toEqual({ kind: 'answer' })
    expect(textWait('Pergunta (`foo?`)')).toEqual({ kind: 'answer' })
    expect(textWait('Fiz.\n\nQual prefere? 👍🏽')).toEqual({ kind: 'answer' })
    expect(textWait('Fiz.\n\nQual prefere? 🇧🇷')).toEqual({ kind: 'answer' })
    expect(textWait('Fiz.\n\nQual prefere? 1️⃣')).toEqual({ kind: 'answer' })
    expect(textWait('Fiz.\n\nQual prefere? 👨‍💻 ✅')).toEqual({ kind: 'answer' })
    // A number after the question is text, not a keycap.
    expect(textWait('Fiz.\n\nQual prefere? 1')).toBeNull()
  })

  it('C3 plain text is no wait', () => {
    expect(textWait('Merge feito. Testes verdes.')).toBeNull()
    expect(textWait('Você perguntou se dava? Dava.\n\nPronto, ajustado.')).toBeNull()
    expect(textWait('')).toBeNull()
  })

  it('C4 code fence questions and approvals do not count', () => {
    expect(textWait('Rodei:\n\n```\nconfirm? [y/N]\n```')).toBeNull()
    expect(textWait('Quer que eu siga?\n\n```ts\nconst ok = a ? b : c\n```')).toEqual({ kind: 'answer' })
    expect(textWait('Resultado:\n\n```\nAprova o spec?\n```\n\nTudo certo.')).toBeNull()
  })

  it('C5 approval subject: spec, then tasks, then plan, then generic', () => {
    expect(textWait('Aprova o spec? Depois escrevo as tasks e o plano.')).toEqual({ kind: 'spec' })
    expect(textWait('Aprova as tasks? Sigo o plano.')).toEqual({ kind: 'tasks' })
    expect(textWait('Aprova as tarefas?')).toEqual({ kind: 'tasks' })
    expect(textWait('Aprova o plano?')).toEqual({ kind: 'plan' })
    expect(textWait('Can you approve the plan?')).toEqual({ kind: 'plan' })
    expect(textWait('Confirma a mudança?')).toEqual({ kind: 'approval' })
    // The sentence that asks decides, not an approval it reports.
    expect(textWait('Spec aprovado. Posso seguir para as tasks?')).toEqual({ kind: 'tasks' })
    expect(textWait('O spec foi aprovado. Escrevo as tasks agora?')).toEqual({ kind: 'tasks' })
    expect(textWait('O spec foi aprovado. Escrevo as tasks agora? Aprova?')).toEqual({ kind: 'tasks' })
    expect(textWait('Tasks prontas.\nAprova o plano? Depois sigo.')).toEqual({ kind: 'plan' })
    // The asking sentence has no subject: the paragraph gives it.
    expect(textWait('O spec está em spec.md. Aprova?')).toEqual({ kind: 'spec' })
    // Word boundaries: "planilha" is not a plan.
    expect(textWait('Aprova a planilha?')).toEqual({ kind: 'approval' })
  })

  it('C25 no message is no wait', () => {
    expect(textWait(null)).toBeNull()
    expect(textWait(undefined)).toBeNull()
  })
})

describe('waitLabel', () => {
  it('C12 approval labels', () => {
    expect(waitLabel({ kind: 'spec' })).toBe('Aprovar spec')
    expect(waitLabel({ kind: 'tasks' })).toBe('Aprovar tasks')
    expect(waitLabel({ kind: 'plan' })).toBe('Aprovar plano')
    expect(waitLabel({ kind: 'approval' })).toBe('Aguardando aprovação')
  })

  it('C13 answer label', () => {
    expect(waitLabel({ kind: 'answer' })).toBe('Aguardando resposta')
  })

  it('C14 AskUserQuestion label', () => {
    expect(toolWait('AskUserQuestion')).toEqual({ kind: 'question' })
    expect(waitLabel(toolWait('AskUserQuestion')!)).toBe('Pergunta pra você')
  })

  it('C15 ExitPlanMode label', () => {
    expect(toolWait('ExitPlanMode')).toEqual({ kind: 'plan' })
    expect(waitLabel(toolWait('ExitPlanMode')!)).toBe('Aprovar plano')
    expect(toolWait('Bash')).toBeNull()
    expect(toolWait(null)).toBeNull()
  })

  it('C16 permission label', () => {
    expect(notificationWait('Claude needs your permission to use Bash')).toEqual({ kind: 'permission', tool: 'Bash' })
    expect(waitLabel(notificationWait('Claude needs your permission to use Bash')!)).toBe('Permissão · Bash')
    expect(waitLabel(notificationWait('Claude needs your permission to use mcp__clickup__clickup_get_task.')!)).toBe('Permissão · mcp__clickup__clickup_get_task')
  })

  it('C17 other notification', () => {
    expect(notificationWait('Claude is waiting for your input')).toEqual({ kind: 'input' })
    expect(notificationWait(null)).toEqual({ kind: 'input' })
    expect(waitLabel({ kind: 'input' })).toBe('Aguardando você')
  })
})

describe('waitBody', () => {
  it('C22 approval bodies', () => {
    expect(waitBody({ kind: 'spec' })).toBe('Claude quer aprovar o spec')
    expect(waitBody({ kind: 'tasks' })).toBe('Claude quer aprovar as tasks')
    expect(waitBody({ kind: 'plan' })).toBe('Claude quer aprovar um plano')
    expect(waitBody({ kind: 'approval' })).toBe('Claude aguarda sua aprovação')
  })

  it('C23 answer body', () => {
    expect(waitBody({ kind: 'answer' })).toBe('Claude tem uma pergunta para você')
  })
})

describe('backgroundSuffix', () => {
  it('counts tasks still in the background', () => {
    expect(backgroundSuffix(0)).toBe('')
    expect(backgroundSuffix(1)).toBe(' · 1 em segundo plano')
    expect(backgroundSuffix(3)).toBe(' · 3 em segundo plano')
  })
})

const ev = (event: string, extra: Partial<HookEvent> = {}): HookEvent => ({
  ptyId: null,
  sessionId: 's1',
  cwd: '/repo',
  event,
  toolName: null,
  message: null,
  source: null,
  notificationType: null,
  agentId: null,
  prompt: null,
  lastMessage: null,
  backgroundTasks: null,
  ...extra
})

/** Feeds events in order the way the bridge does; each gets a later time. */
function feed(...events: HookEvent[]): LiveStatus {
  let st: LiveStatus | undefined
  let turn: Turn = NEW_TURN
  events.forEach((e, i) => {
    st = nextStatus(st, e, turn, 1000 + i)
    turn = turnAfter(e, turn, st)
  })
  return st!
}

describe('nextStatus', () => {
  it('C1 Stop asking to approve the spec waits for it', () => {
    expect(feed(ev('UserPromptSubmit'), ev('Stop', { lastMessage: 'Pronto.\n\nAprova o spec?' }))).toMatchObject({ state: 'waiting', wait: { kind: 'spec' }, lastEvent: 'Stop' })
  })

  it('C25 Stop without a message stays idle', () => {
    expect(feed(ev('UserPromptSubmit'), ev('Stop'))).toMatchObject({ state: 'idle', wait: null, lastEvent: 'Stop' })
    expect(feed(ev('UserPromptSubmit'), ev('Stop', { lastMessage: 'Merge feito.' }))).toMatchObject({ state: 'idle', wait: null })
  })

  it('C6 prompt clears a text wait', () => {
    expect(feed(ev('Stop', { lastMessage: 'Aprova o spec?' }), ev('UserPromptSubmit'))).toMatchObject({ state: 'running', wait: null, lastEvent: 'UserPromptSubmit' })
  })

  it('C7 subagent after Stop changes nothing', () => {
    const stop = feed(ev('UserPromptSubmit'), ev('PreToolUse', { toolName: 'Agent' }), ev('Stop', { lastMessage: 'Aprova o spec?', backgroundTasks: [{ id: 'a1', status: 'running' }] }))
    const after = feed(
      ev('UserPromptSubmit'),
      ev('PreToolUse', { toolName: 'Agent' }),
      ev('Stop', { lastMessage: 'Aprova o spec?', backgroundTasks: [{ id: 'a1', status: 'running' }] }),
      ev('PreToolUse', { toolName: 'Bash', agentId: 'a1' }),
      ev('PostToolUse', { toolName: 'Bash', agentId: 'a1' })
    )
    expect(after).toEqual(stop)
    expect(after).toMatchObject({ state: 'waiting', wait: { kind: 'spec' }, lastEvent: 'Stop', lastTool: 'Agent', at: 1002 })
    // A finished turn with no wait stays idle (and unread) too.
    expect(feed(ev('Stop'), ev('PreToolUse', { toolName: 'Bash', agentId: 'a1' }))).toMatchObject({ state: 'idle', lastEvent: 'Stop', at: 1000, lastTool: null })
  })

  it('C8 subagent inside the turn keeps running', () => {
    expect(feed(ev('UserPromptSubmit'), ev('PreToolUse', { toolName: 'Agent' }), ev('PreToolUse', { toolName: 'Bash', agentId: 'a1' }))).toMatchObject({ state: 'running', lastTool: 'Bash' })
    // A new turn reopens: the next subagent tool after a prompt is running again.
    expect(feed(ev('Stop'), ev('UserPromptSubmit'), ev('PreToolUse', { toolName: 'Bash', agentId: 'a1' }))).toMatchObject({ state: 'running', lastEvent: 'PreToolUse' })
    // A main tool call (woken by a task notification, no prompt) reopens the turn too.
    expect(feed(ev('Stop'), ev('PreToolUse', { toolName: 'Read' }), ev('PreToolUse', { toolName: 'Bash', agentId: 'a1' }))).toMatchObject({ state: 'running', lastTool: 'Bash' })
  })

  it('C27 task notification keeps the wait', () => {
    const notify = ev('UserPromptSubmit', { prompt: '<task-notification>\n<task-id>a1</task-id>\n<status>completed</status>' })
    const asked = [ev('UserPromptSubmit'), ev('Stop', { lastMessage: 'Aprova o spec?' })]
    // While Claude works on the notification it is running; the turn that asks nothing new still waits for the spec.
    expect(feed(...asked, notify)).toMatchObject({ state: 'running', wait: null })
    expect(feed(...asked, notify, ev('Stop', { lastMessage: 'Sua aprovação do spec continua pendente.' }))).toMatchObject({ state: 'waiting', wait: { kind: 'spec' }, lastEvent: 'Stop' })
    // A subagent handing its report back is not the user either.
    const handback = ev('UserPromptSubmit', { prompt: 'Another Claude session sent a message:\n<agent-message from="a1640ae2afc5192db">\n[Subagent hand-back] ...' })
    expect(feed(...asked, handback, ev('Stop', { lastMessage: 'Subagente terminou. A aprovação do spec segue pendente.' }))).toMatchObject({ state: 'waiting', wait: { kind: 'spec' } })
    expect(feed(...asked, ev('UserPromptSubmit', { prompt: '<agent-message from="x">oi</agent-message>' }), ev('Stop', { lastMessage: 'Ok.' }))).toMatchObject({ state: 'waiting', wait: { kind: 'spec' } })
    // Twice in a row, still waiting.
    expect(feed(...asked, notify, ev('Stop', { lastMessage: 'Ok.' }), notify, ev('Stop', { lastMessage: 'Pronto.' }))).toMatchObject({ state: 'waiting', wait: { kind: 'spec' } })
    // A turn that asks something new shows the new reason.
    expect(feed(...asked, notify, ev('Stop', { lastMessage: 'Quer ver a saída?' }))).toMatchObject({ state: 'waiting', wait: { kind: 'answer' } })
    // The user's own prompt answers: the next plain Stop is idle.
    expect(feed(...asked, ev('UserPromptSubmit', { prompt: 'sim' }), ev('Stop', { lastMessage: 'Feito.' }))).toMatchObject({ state: 'idle', wait: null })
    // Only a prompt that starts with the marker is Claude waking up: the user's answer that mentions one answers.
    for (const prompt of ['sim, aprovado. O que era aquele <task-notification>?', 'ok. Another Claude session sent a message: era isso?', 'sim <agent-message from="x">'])
      expect(feed(...asked, ev('UserPromptSubmit', { prompt }), ev('Stop', { lastMessage: 'Era o fim do subagente.' }))).toMatchObject({ state: 'idle', wait: null })
    // Nothing was asked: a woken turn ends idle.
    expect(feed(ev('UserPromptSubmit'), ev('Stop', { lastMessage: 'Feito.' }), notify, ev('Stop', { lastMessage: 'Pronto.' }))).toMatchObject({ state: 'idle', wait: null })
  })

  it('C28 restart forgets background and the unanswered wait', () => {
    const asked = [ev('UserPromptSubmit'), ev('Stop', { lastMessage: 'Aprova o spec?', backgroundTasks: [{ id: 'a1', status: 'running' }] })]
    const notify = ev('UserPromptSubmit', { prompt: '<task-notification>\n<task-id>a1</task-id>' })
    for (const restart of [[ev('SessionEnd')], [ev('SessionEnd'), ev('SessionStart', { source: 'resume' })], [ev('SessionStart', { source: 'clear' })], [ev('SessionStart', { source: 'startup' })]]) {
      expect(feed(...asked, ...restart).background).toEqual([])
      expect(liveLabel(feed(...asked, ...restart))?.text).not.toContain('segundo plano')
      expect(feed(...asked, ...restart, notify, ev('Stop', { lastMessage: 'ok' }))).toMatchObject({ state: 'idle', wait: null })
    }
    // Compacting keeps the same process: tasks and the question stay.
    expect(feed(...asked, ev('SessionStart', { source: 'compact' })).background).toEqual(['a1'])
    expect(feed(...asked, ev('SessionStart', { source: 'compact' }), notify, ev('Stop', { lastMessage: 'ok' }))).toMatchObject({ state: 'waiting', wait: { kind: 'spec' } })
  })

  it('C9 Stop keeps only running background ids', () => {
    const st = feed(
      ev('Stop', {
        backgroundTasks: [
          { id: 'a1', type: 'subagent', status: 'running' },
          { id: 'b2', type: 'bash', status: 'completed' },
          { id: 'c3', type: 'subagent', status: 'running' }
        ]
      })
    )
    expect(st.background).toEqual(['a1', 'c3'])
    // The next Stop replaces the list.
    expect(feed(ev('Stop', { backgroundTasks: [{ id: 'a1', status: 'running' }] }), ev('UserPromptSubmit'), ev('Stop', { backgroundTasks: [] })).background).toEqual([])
  })

  it('C10 SubagentStop drops its id and keeps the rest', () => {
    const before = feed(ev('Stop', { lastMessage: 'Aprova o spec?', backgroundTasks: [{ id: 'a1', status: 'running' }, { id: 'c3', status: 'running' }] }))
    const after = feed(
      ev('Stop', { lastMessage: 'Aprova o spec?', backgroundTasks: [{ id: 'a1', status: 'running' }, { id: 'c3', status: 'running' }] }),
      ev('SubagentStop', { agentId: 'a1' })
    )
    expect(after.background).toEqual(['c3'])
    expect(after).toEqual({ ...before, background: ['c3'] })
    // Without an agent id (the prompt-suggestion fork) nothing is dropped.
    expect(feed(ev('Stop', { backgroundTasks: [{ id: 'a1', status: 'running' }] }), ev('SubagentStop')).background).toEqual(['a1'])
  })

  it('C11 prompt keeps background ids', () => {
    expect(feed(ev('Stop', { backgroundTasks: [{ id: 'a1', status: 'running' }] }), ev('UserPromptSubmit')).background).toEqual(['a1'])
  })

  it('C26 bad background is no ids', () => {
    expect(feed(ev('Stop')).background).toEqual([])
    expect(feed(ev('Stop', { backgroundTasks: 'x' as unknown as unknown[] })).background).toEqual([])
    expect(feed(ev('Stop', { backgroundTasks: [null, 3, { status: 'running' }, { id: 7, status: 'running' }] })).background).toEqual([])
  })

  it('question tools and notifications carry their reason', () => {
    expect(feed(ev('PreToolUse', { toolName: 'AskUserQuestion' }))).toMatchObject({ state: 'waiting', wait: { kind: 'question' } })
    expect(feed(ev('PreToolUse', { toolName: 'ExitPlanMode' }))).toMatchObject({ state: 'waiting', wait: { kind: 'plan' } })
    expect(feed(ev('Notification', { message: 'Claude needs your permission to use Bash' }))).toMatchObject({ state: 'waiting', wait: { kind: 'permission', tool: 'Bash' } })
    expect(feed(ev('PreToolUse', { toolName: 'AskUserQuestion' }), ev('PostToolUse', { toolName: 'AskUserQuestion' }))).toMatchObject({ state: 'running', wait: null })
    expect(feed(ev('Stop', { lastMessage: 'Aprova o spec?' }), ev('Notification', { notificationType: 'idle_prompt' }))).toMatchObject({ state: 'waiting', wait: { kind: 'spec' }, lastEvent: 'Stop' })
  })
})

describe('HookBridge payload', () => {
  let dir: string
  let bridge: HookBridge
  const got: LiveStatus[] = []

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iaide-wait-'))
    got.length = 0
    bridge = new HookBridge(path.join(dir, 'hook-settings.json'), (_ev, status) => got.push(status))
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
    await fetch(url, { method: 'POST', body: JSON.stringify({ session_id: 's1', cwd: '/repo', ...body }) })
    while (got.length === n) await new Promise((r) => setTimeout(r, 5))
  }

  it('C27 task notification keeps the wait on the bridge (captured payload shape)', async () => {
    await post({ hook_event_name: 'UserPromptSubmit', prompt: 'escreve o spec' })
    await post({ hook_event_name: 'Stop', last_assistant_message: 'Aprova o spec?' })
    await post({ hook_event_name: 'UserPromptSubmit', prompt: '<task-notification>\n<task-id>ac1001a733b3e595b</task-id>\n<tool-use-id>toolu_01</tool-use-id>' })
    expect(bridge.live.get('s1')).toMatchObject({ state: 'running', wait: null })
    await post({ hook_event_name: 'Stop', last_assistant_message: 'Sua aprovação do spec continua pendente.' })
    expect(bridge.live.get('s1')).toMatchObject({ state: 'waiting', wait: { kind: 'spec' } })
    await post({ hook_event_name: 'UserPromptSubmit', prompt: 'sim' })
    await post({ hook_event_name: 'Stop', last_assistant_message: 'Feito.' })
    expect(bridge.live.get('s1')).toMatchObject({ state: 'idle', wait: null })
  })

  it('C7 subagent after Stop changes nothing (captured payload shape)', async () => {
    await post({ hook_event_name: 'UserPromptSubmit' })
    await post({ hook_event_name: 'PreToolUse', tool_name: 'Agent' })
    await post({
      hook_event_name: 'Stop',
      last_assistant_message: 'Agent launched in background.\n\nAprova o spec?',
      background_tasks: [{ id: 'ae7729c30f3af9906', type: 'subagent', status: 'running', agent_type: 'general-purpose' }]
    })
    const stop = bridge.live.get('s1')!
    expect(stop).toMatchObject({ state: 'waiting', wait: { kind: 'spec' }, background: ['ae7729c30f3af9906'] })
    await new Promise((r) => setTimeout(r, 5))
    await post({ hook_event_name: 'PreToolUse', tool_name: 'Bash', agent_id: 'ae7729c30f3af9906', agent_type: 'general-purpose' })
    expect(bridge.live.get('s1')).toEqual(stop)
    await post({ hook_event_name: 'SubagentStop', agent_id: 'ae7729c30f3af9906', last_assistant_message: 'done' })
    expect(bridge.live.get('s1')).toEqual({ ...stop, background: [] })
  })
})

describe('attention for a text wait', () => {
  it('C29 a kept wait does not notify again', () => {
    const notify = ev('UserPromptSubmit', { prompt: '<task-notification>\n<task-id>a1</task-id>' })
    const again = ev('Stop', { lastMessage: 'Subagente terminou. A aprovação do spec segue pendente.' })
    const st = feed(ev('UserPromptSubmit'), ev('Stop', { lastMessage: 'Aprova o spec?' }), notify, again)
    expect(st).toMatchObject({ state: 'waiting', wait: { kind: 'spec' } })
    expect(attentionOf(again, st)).toBeNull()
    // A woken turn that asks something new does announce it.
    const fresh = ev('Stop', { lastMessage: 'Quer ver a saída?' })
    expect(attentionOf(fresh, feed(ev('UserPromptSubmit'), ev('Stop', { lastMessage: 'Aprova o spec?' }), notify, fresh))).toEqual({ kind: 'attention', body: 'Claude tem uma pergunta para você' })
  })

  it('C21 Stop with wait notifies', () => {
    expect(attentionKind('Stop', null, null, { kind: 'spec' })).toBe('attention')
    expect(attentionKind('Stop', null, null, { kind: 'answer' })).toBe('attention')
    expect(attentionBody('Stop', null, null, { kind: 'spec' })).toBe('Claude quer aprovar o spec')
    expect(attentionBody('Stop', null, null, { kind: 'answer' })).toBe('Claude tem uma pergunta para você')
    // What the main process announces for the status the bridge hands over.
    const stop = ev('Stop', { lastMessage: 'Aprova as tasks?' })
    expect(attentionOf(stop, feed(ev('UserPromptSubmit'), stop))).toEqual({ kind: 'attention', body: 'Claude quer aprovar as tasks' })
    const ask = ev('Stop', { lastMessage: 'Quer ver a saída?' })
    expect(attentionOf(ask, feed(ev('UserPromptSubmit'), ask))).toEqual({ kind: 'attention', body: 'Claude tem uma pergunta para você' })
    // Permission prompts and questions keep announcing.
    const perm = ev('Notification', { message: 'Claude needs your permission to use Bash' })
    expect(attentionOf(perm, feed(perm))).toEqual({ kind: 'attention', body: 'Claude needs your permission to use Bash' })
    const q = ev('PreToolUse', { toolName: 'AskUserQuestion' })
    expect(attentionOf(q, feed(q))).toEqual({ kind: 'attention', body: 'Claude tem uma pergunta para você' })
  })

  it('C24 plain Stop silent', () => {
    expect(attentionKind('Stop', null, null, null)).toBeNull()
    expect(attentionKind('Stop', null)).toBeNull()
    const done = ev('Stop', { lastMessage: 'Merge feito.' })
    expect(attentionOf(done, feed(ev('UserPromptSubmit'), done))).toBeNull()
    // Other events keep their rules.
    expect(attentionKind('Notification', 'idle_prompt', null, { kind: 'spec' })).toBeNull()
    expect(attentionKind('PreToolUse', null, 'Bash', null)).toBeNull()
  })
})

const status = (o: Partial<LiveStatus>): LiveStatus => ({ sessionId: 's1', cwd: '/r', state: 'idle', lastEvent: 'Stop', lastTool: null, at: 100, wait: null, background: [], ...o })
const entry = (o: Partial<ChatEntry> = {}): ChatEntry => ({ sessionId: 's1', title: 't', lastAt: 100, ptyId: 'p', pinned: false, indexed: true, pending: null, ...o })
const card = (st: LiveStatus): ReturnType<typeof chatCard> => chatCard(entry({ pending: pendingOf(st, 200) }), st, null, () => 'agora')

describe('live label', () => {
  it('C18 background suffix', () => {
    expect(card(status({ background: ['a1'] }))).toMatchObject({ status: 'Parado · 1 em segundo plano' })
    expect(card(status({ state: 'waiting', wait: { kind: 'spec' }, background: ['a1', 'b2'] }))).toMatchObject({ status: 'Aprovar spec · 2 em segundo plano' })
    // Unread: the Stop is newer than the last time the chat was seen.
    expect(chatCard(entry({ pending: pendingOf(status({ at: 300, background: ['a1'] }), 200) }), status({ at: 300, background: ['a1'] }), null, () => '')).toMatchObject({ status: 'Nova resposta · 1 em segundo plano' })
    expect(card(status({ state: 'running', lastEvent: 'PreToolUse', lastTool: 'Bash', background: ['a1'] }))).toMatchObject({ status: 'Rodando · Bash' })
    expect(liveLabel(status({ state: 'running', lastEvent: 'UserPromptSubmit', background: ['a1'] }))).toEqual({ text: 'Rodando', tone: 'run' })
    expect(card(status({}))).toMatchObject({ status: 'Parado' })
  })

  it('C20 tones', () => {
    for (const wait of [{ kind: 'spec' as const }, { kind: 'answer' as const }, { kind: 'question' as const }, { kind: 'permission' as const, tool: 'Bash' }, null]) {
      const st = status({ state: 'waiting', wait, lastEvent: 'Notification' })
      expect(card(st)).toMatchObject({ tone: 'wait', edge: 'wait' })
      expect(liveLabel(st)?.tone).toBe('wait')
    }
    expect(card(status({ state: 'waiting', wait: { kind: 'permission', tool: 'Bash' } }))).toMatchObject({ status: 'Permissão · Bash' })
    expect(card(status({ state: 'waiting', wait: { kind: 'question' } }))).toMatchObject({ status: 'Pergunta pra você' })
    expect(card(status({ state: 'waiting', wait: null }))).toMatchObject({ status: 'Aguardando você' })
    expect(card(status({ state: 'running', lastEvent: 'PreToolUse', lastTool: 'Edit' }))).toMatchObject({ status: 'Rodando · Edit', tone: 'run', edge: 'run' })
    expect(liveLabel(status({ state: 'running', lastTool: 'Edit' }))).toEqual({ text: 'Rodando · Edit', tone: 'run' })
    expect(liveLabel(status({ at: 300 }), 'unread')).toEqual({ text: 'Nova resposta', tone: 'run' })
    expect(liveLabel(status({}))).toEqual({ text: 'Parado', tone: 'idle' })
    expect(liveLabel(undefined)).toBeNull()
  })
})
