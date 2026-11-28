// Why a live session waits for the user, and the text each view shows for it. Pure rules shared by main and renderer.
import type { Pending } from './attention'
import type { LiveStatus } from './types'

/**
 * `spec`/`tasks`/`plan`/`approval` = asks for an approval; `answer` = ends the turn with a question in text;
 * `question` = `AskUserQuestion`; `permission` = a permission prompt for `tool`; `input` = any other `Notification`.
 */
export type WaitKind = 'spec' | 'tasks' | 'plan' | 'approval' | 'answer' | 'question' | 'permission' | 'input'

export interface WaitReason {
  kind: WaitKind
  tool?: string
}

const APPROVAL = /aprov|approv|confirm|\b(posso|podemos)\s+(seguir|prosseguir|continuar|come[cç]ar|implementar)\b|\bsigo\?|\bgo ahead\b|\bproceed\b/i
/** Without one of these, an approval word only reports ("Spec aprovado e mergeado."). */
const REQUEST = /\?|\baguardo\b|\bme (diz|avisa)\b|\b(seu|teu) ok\b|\blet me know\b/i
/** What may follow the `?` of a question line: markdown closers and emoji, with skin tones, flags and keycaps. */
const TRAILER = /(?:[\s*_`)\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\uFE0F\u200D]|[0-9#*]\uFE0F?\u20E3)+$/u

/** Last paragraph of the text outside fenced code blocks: where Claude puts its question or request. */
function lastParagraph(text: string): string {
  const prose = text.replace(/```[\s\S]*?(```|$)/g, '')
  const paragraphs = prose.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
  return paragraphs[paragraphs.length - 1] ?? ''
}

function subjectIn(text: string): WaitKind | null {
  if (/\bspecs?\b/i.test(text)) return 'spec'
  if (/\b(tasks?|tarefas?)\b/i.test(text)) return 'tasks'
  if (/\b(plano|plan)\b/i.test(text)) return 'plan'
  return null
}

/** What the approval is for: the sentence that makes the request decides ("Spec aprovado. Posso seguir para as tasks?" is tasks). */
function approvalSubject(p: string): WaitKind {
  const asked = p.split(/(?<=[.!?])\s+|\n/).filter((x) => REQUEST.test(x)).map(subjectIn).filter((k) => k !== null)
  return asked.pop() ?? subjectIn(p) ?? 'approval'
}

/** What the last message of a turn (`Stop`'s `last_assistant_message`) waits for, or null when it waits for nothing. */
export function textWait(message: string | null | undefined): WaitReason | null {
  const p = lastParagraph(message ?? '')
  if (!p) return null
  if (APPROVAL.test(p) && REQUEST.test(p)) return { kind: approvalSubject(p) }
  if (p.split('\n').some((line) => line.replace(TRAILER, '').endsWith('?'))) return { kind: 'answer' }
  return null
}

/** A `Notification` (not the idle reminder): a permission prompt names its tool. */
export function notificationWait(message: string | null | undefined): WaitReason {
  const tool = /permission to use ([^\s.,;:!?]+)/i.exec(message ?? '')?.[1]
  return tool ? { kind: 'permission', tool } : { kind: 'input' }
}

/** Tools that stop the turn until the user answers. */
export function toolWait(toolName: string | null | undefined): WaitReason | null {
  if (toolName === 'AskUserQuestion') return { kind: 'question' }
  if (toolName === 'ExitPlanMode') return { kind: 'plan' }
  return null
}

const LABEL: Record<WaitKind, string> = {
  spec: 'Aprovar spec',
  tasks: 'Aprovar tasks',
  plan: 'Aprovar plano',
  approval: 'Aguardando aprovação',
  answer: 'Aguardando resposta',
  question: 'Pergunta pra você',
  permission: 'Aguardando você',
  input: 'Aguardando você'
}

export function waitLabel(w: WaitReason): string {
  return w.kind === 'permission' && w.tool ? `Permissão · ${w.tool}` : LABEL[w.kind]
}

const BODY: Record<WaitKind, string> = {
  spec: 'Claude quer aprovar o spec',
  tasks: 'Claude quer aprovar as tasks',
  plan: 'Claude quer aprovar um plano',
  approval: 'Claude aguarda sua aprovação',
  answer: 'Claude tem uma pergunta para você',
  question: 'Claude tem uma pergunta para você',
  permission: 'Claude aguarda você',
  input: 'Claude aguarda você'
}

/** Text of the notification a wait announces. */
export function waitBody(w: WaitReason): string {
  return BODY[w.kind]
}

/** Appended to a waiting or unread session's text while subagents or tasks still run in the background. */
export function backgroundSuffix(n: number): string {
  return n > 0 ? ` · ${n} em segundo plano` : ''
}

/** Turn over, but subagents or tasks it left still work: the chat is not stopped. */
export function backgroundOnly(status: LiveStatus | undefined): boolean {
  return status?.state === 'idle' && status.background.length > 0
}

export interface LiveLabel {
  text: string
  tone: 'wait' | 'run' | 'idle'
}

/** Status text of a live session, the same in every view; `pending` comes from `pendingOf` where the view knows it. */
export function liveLabel(status: LiveStatus | undefined, pending: Pending = null): LiveLabel | null {
  if (!status) return null
  const bg = backgroundSuffix(status.background.length)
  if (pending === 'waiting' || status.state === 'waiting') return { text: waitLabel(status.wait ?? { kind: 'input' }) + bg, tone: 'wait' }
  if (pending === 'unread') return { text: 'Nova resposta' + bg, tone: 'run' }
  if (status.state === 'running') return { text: status.lastTool ? `Rodando · ${status.lastTool}` : 'Rodando', tone: 'run' }
  if (backgroundOnly(status)) return { text: `${status.background.length} em segundo plano`, tone: 'run' }
  if (status.state === 'idle') return { text: 'Parado', tone: 'idle' }
  return { text: 'Encerrado', tone: 'idle' }
}
