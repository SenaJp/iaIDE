# Waiting Reason Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: inline - `LiveStatus` ganha `wait: WaitReason | null` e `background: string[]`. Todas as regras são puras em `src/shared/waitReason.ts` (ler o texto do `Stop`, motivo da `Notification`/ferramenta, texto e corpo do aviso, rótulo ao vivo) (L-001). `HookBridge` lê `agent_id`, `last_assistant_message` e `background_tasks` do payload e monta o próximo `LiveStatus` numa função pura `nextStatus(prev, ev)`. `attentionKind`/`attentionBody` passam a receber o motivo. Os componentes só chamam `liveLabel`.
**Status**: Done
**Approved**: 2026-11-27 - user: "Aprovado"
**Mutations**: 3
**Build**: `npm run typecheck`; `npm run build`

---

## Test Coverage Matrix

> Samples: `tests/hook-bridge.test.ts`, `tests/chat-cards.test.ts`, `tests/quiet-attention.test.ts`, `vitest.config.mts`. Lição confirmada L-001: toda regra que decide o que a barra mostra fica em `src/shared/` com teste unitário.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Wait rules (`src/shared/waitReason.ts`) | unit | WR-01 a WR-05, WR-12 a WR-18, WR-22, WR-23, WR-25: os dois lados de cada regra | `tests/waiting-reason.test.ts` | `npx vitest run` |
| Hook bridge (`src/main/services/hookBridge.ts`) | unit + integração HTTP | WR-06 a WR-11, WR-26; payload real pelo servidor | `tests/waiting-reason.test.ts` | `npx vitest run` |
| Attention routing (`src/shared/attention.ts`) | unit | WR-21, WR-24 | `tests/waiting-reason.test.ts` | `npx vitest run` |
| Chat card (`src/shared/chats.ts`) | unit | WR-19, WR-20 | `tests/waiting-reason.test.ts` | `npx vitest run` |
| React components (`src/renderer/**/*.tsx`) | none | build gate + walk (sem DOM tests no repo) | - | `npm run typecheck` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | Tarefas só com testes unitários | `npm test` |
| Build | Mudança de tipo ou componente | `npm run typecheck && npm test` |

---

## Execution Plan

### Phase 1: Regras, bridge e vistas

```
T1 → T2 → T3 → T4 → T5
```

---

## Task Breakdown

### T1: Regras puras de espera

**What**: `WaitReason` (`{ kind: 'spec' | 'tasks' | 'plan' | 'approval' | 'answer' | 'question' | 'permission' | 'input'; tool?: string }`), `textWait(msg)`, `notificationWait(message)`, `toolWait(toolName)`, `waitLabel(w)`, `waitBody(w)`, `backgroundSuffix(n)`.
**Where**: `src/shared/waitReason.ts`
**Depends on**: None
**Requirement**: WR-01, WR-02, WR-03, WR-04, WR-05, WR-12, WR-13, WR-14, WR-15, WR-16, WR-17, WR-22, WR-23, WR-25

**Done when**:

- [x] `tests/waiting-reason.test.ts` cobre C1-C5, C12-C17, C22, C23, C25
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: unit
**Gate**: build

---

### T2: `LiveStatus` com motivo e segundo plano; `nextStatus` no bridge

**What**: `wait` e `background` em `LiveStatus` (`src/shared/types.ts`); `HookEvent` lê `agentId`, `lastMessage`, `backgroundTasks`; `nextStatus(prev, ev)` aplica WR-01..WR-11 e WR-26; `handle` usa `nextStatus`.
**Where**: `src/main/services/hookBridge.ts`
**Depends on**: T1
**Requirement**: WR-06, WR-07, WR-08, WR-09, WR-10, WR-11, WR-26

**Done when**:

- [x] `tests/waiting-reason.test.ts` cobre C6-C11, C26 (unidade e pelo servidor HTTP); `hook-bridge.test.ts` segue verde
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: unit
**Gate**: build

---

### T3: Aviso de atenção para espera por texto

**What**: `attentionKind` e `attentionBody` recebem o `wait` da sessão; `Stop` com `wait` notifica; `src/main/index.ts` passa `status.wait`.
**Where**: `src/shared/attention.ts`
**Depends on**: T2
**Requirement**: WR-21, WR-24

**Done when**:

- [x] `tests/waiting-reason.test.ts` cobre C21, C24; `quiet-attention.test.ts` segue verde
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: unit
**Gate**: build

---

### T4: Rótulo ao vivo no card da conversa

**What**: `liveLabel(status, pending)` em `waitReason.ts` decide texto e tom; `chatCard` usa ele.
**Where**: `src/shared/chats.ts`
**Depends on**: T3
**Requirement**: WR-18, WR-20

**Done when**:

- [x] `tests/waiting-reason.test.ts` cobre C18, C20; `chat-cards.test.ts` segue verde
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: unit
**Gate**: build

---

### T5: Mesmo texto na worktree, visão geral e detalhe

**What**: `Sidebar.tsx`, `Overview.tsx` e `SessionDetail.tsx` trocam `STATE_LABEL`/`lastTool` por `liveLabel`.
**Where**: `src/renderer/src/features/sidebar/Sidebar.tsx` (e `Overview.tsx`, `SessionDetail.tsx`, tooltip de `SessionsList.tsx`)
**Depends on**: T4
**Requirement**: WR-19

**Done when**:

- [x] typecheck + build verdes; walk mostra o mesmo texto nas três vistas (C19)
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none - componentes React sem DOM tests; regra coberta em T4
**Gate**: build

---

## Checks

**C1** - `Stop` com "Aprova o spec?" no fim → `waiting`, motivo `spec` (WR-01)
Proof: `npx vitest run tests/waiting-reason.test.ts -t "C1 approval word"`

**C2** - última linha terminando em `?` (com `**`, emoji depois) → motivo `answer` (WR-02)
Proof: `npx vitest run tests/waiting-reason.test.ts -t "C2 trailing question"`

**C3** - texto sem pergunta nem aprovação → nenhum motivo (WR-03)
Proof: `npx vitest run tests/waiting-reason.test.ts -t "C3 plain text"`

**C4** - pergunta só dentro de bloco de código não conta (WR-04)
Proof: `npx vitest run tests/waiting-reason.test.ts -t "C4 code fence"`

**C5** - assunto spec > tasks > plano > aprovação genérica (WR-05)
Proof: `npx vitest run tests/waiting-reason.test.ts -t "C5 approval subject"`

**C6** - `UserPromptSubmit` depois da espera por texto → `running`, sem motivo (WR-06)
Proof: `npx vitest run tests/waiting-reason.test.ts -t "C6 prompt clears"`

**C7** - ferramenta de subagente depois do `Stop` não muda estado, motivo, `lastEvent`, `at`, ferramenta (WR-07)
Proof: `npx vitest run tests/waiting-reason.test.ts -t "C7 subagent after Stop"`

**C8** - ferramenta de subagente dentro do turno → `running` (WR-08)
Proof: `npx vitest run tests/waiting-reason.test.ts -t "C8 subagent inside the turn"`

**C9** - `Stop` guarda só os ids `running` de `background_tasks` (WR-09)
Proof: `npx vitest run tests/waiting-reason.test.ts -t "C9 Stop keeps only running background ids"`

**C10** - `SubagentStop` tira o id dele, mantém estado, `lastEvent`, `at` (WR-10)
Proof: `npx vitest run tests/waiting-reason.test.ts -t "C10 SubagentStop drops its id"`

**C11** - `UserPromptSubmit` mantém os ids (WR-11)
Proof: `npx vitest run tests/waiting-reason.test.ts -t "C11 prompt keeps background"`

**C12** - "Aprovar spec", "Aprovar tasks", "Aprovar plano", "Aguardando aprovação" (WR-12)
Proof: `npx vitest run tests/waiting-reason.test.ts -t "C12 approval labels"`

**C13** - "Aguardando resposta" (WR-13)
Proof: `npx vitest run tests/waiting-reason.test.ts -t "C13 answer label"`

**C14** - `AskUserQuestion` → "Pergunta pra você" (WR-14)
Proof: `npx vitest run tests/waiting-reason.test.ts -t "C14 AskUserQuestion label"`

**C15** - `ExitPlanMode` → "Aprovar plano" (WR-15)
Proof: `npx vitest run tests/waiting-reason.test.ts -t "C15 ExitPlanMode label"`

**C16** - "needs your permission to use Bash" → "Permissão · Bash" (WR-16)
Proof: `npx vitest run tests/waiting-reason.test.ts -t "C16 permission label"`

**C17** - outra `Notification` → "Aguardando você" (WR-17)
Proof: `npx vitest run tests/waiting-reason.test.ts -t "C17 other notification"`

**C18** - " · N em segundo plano" em Parado, espera e Nova resposta; nunca em `running` (WR-18)
Proof: `npx vitest run tests/waiting-reason.test.ts -t "C18 background suffix"`

**C19** - worktree, visão geral e detalhe mostram o texto do card (WR-19)
Proof: walk - com o Claude pedindo "Aprova o spec?" a linha da worktree, o card "Em andamento" da visão geral e o detalhe da conversa mostram "Aprovar spec" em âmbar

**C20** - espera em tom `wait`; `running` e "Nova resposta" em `run` (WR-20)
Proof: `npx vitest run tests/waiting-reason.test.ts -t "C20 tones"`

**C21** - `Stop` com motivo emite aviso `attention` (WR-21)
Proof: `npx vitest run tests/waiting-reason.test.ts -t "C21 Stop with wait notifies"`

**C22** - corpos de aprovação (WR-22)
Proof: `npx vitest run tests/waiting-reason.test.ts -t "C22 approval bodies"`

**C23** - corpo da pergunta em texto (WR-23)
Proof: `npx vitest run tests/waiting-reason.test.ts -t "C23 answer body"`

**C24** - `Stop` sem motivo não avisa (WR-24)
Proof: `npx vitest run tests/waiting-reason.test.ts -t "C24 plain Stop silent"`

**C25** - `Stop` sem `last_assistant_message` → `idle` (WR-25)
Proof: `npx vitest run tests/waiting-reason.test.ts -t "C25 no message"`

**C27** - Turno aberto por `<task-notification>` que termina sem pedir nada volta à espera anterior; um prompt do usuário limpa (WR-27)
Proof: `npx vitest run tests/waiting-reason.test.ts -t "C27 task notification keeps the wait"`

**C28** - `SessionEnd` ou `SessionStart` que não é `compact` zera ids em segundo plano e a espera sem resposta; `compact` mantém (WR-28)
Proof: `npx vitest run tests/waiting-reason.test.ts -t "C28 restart forgets background"`

**C29** - `Stop` que só mantém a espera de um turno anterior não avisa de novo; espera nova do turno avisa (WR-29)
Proof: `npx vitest run tests/waiting-reason.test.ts -t "C29 a kept wait does not notify again"`

**C26** - `background_tasks` ausente ou inválido → nenhum id (WR-26)
Proof: `npx vitest run tests/waiting-reason.test.ts -t "C26 bad background"`

## Handoff

**Dispatched:** Verifier (validate.md) at `4c2793b` - returned
**Walked:** 2026-11-27, app dev desta worktree (`electron-vite dev --remoteDebuggingPort 9355`) com `IAIDE_USER_DATA=/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/376604e0-d3cb-4f90-873c-fe6bb7b755a3/scratchpad/iaide-data`, dirigido por CDP com `/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/376604e0-d3cb-4f90-873c-fe6bb7b755a3/scratchpad/walk/cdp.mjs` e `/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/376604e0-d3cb-4f90-873c-fe6bb7b755a3/scratchpad/walk/w.sh` (escreve direto no PTY via `pty:write`). Projeto `/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/376604e0-d3cb-4f90-873c-fe6bb7b755a3/scratchpad/repos/demo` adicionado por `projects:add`; "+" do projeto abre um claude real (2.1.303, auto mode). Prompt: lançar um subagente com `sleep 30 && ls` sem esperar e terminar com "Aprova o spec?". P1 fim de turno + segundo plano: card e linha da worktree em âmbar "Aprovar spec · 1 em segundo plano" (`walk/4-spec-bg.png`); enquanto o subagente roda, `live:list` nunca mostra `running` fora dos turnos do próprio Claude. O 1º walk achou WR-27: turnos abertos por `<task-notification>` e pelo hand-back `Another Claude session sent a message:` voltavam para "Parado"; corrigido em `4c89ba1` e `644247a`. Re-walk: `waiting spec` → `running` (turno automático) → `waiting spec` → `running` → `waiting spec`, com "Aprovação do spec segue pendente." sem `?` (`walk/8-worktree.png`). P1 texto: visão geral "Em andamento · demo · Aprovar spec" (`walk/9-overview.png`), detalhe da conversa "Aprovar spec" em âmbar (`walk/10-detail.png`). Responder "sim, aprovado" → `running` → `idle` sem motivo (`walk/11-answered.png`). Permissão não foi exercitada no walk (auto mode não pede); coberta por C16/C20.
