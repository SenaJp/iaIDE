import { describe, expect, it } from 'vitest'
import { backgroundSuffix, notificationWait, textWait, toolWait, waitBody, waitLabel } from '../src/shared/waitReason'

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
