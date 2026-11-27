# Scheduled Tasks Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: `.specs/features/scheduled-tasks/design.md`
**Status**: In Progress
**Approved**: 2026-11-27 - user: "Aprovo"
**Mutations**: 3
**Build**: `npm run typecheck`; `npm run build`

---

## Test Coverage Matrix

> Samples: `tests/pomodoro-service.test.ts`, `tests/sidebar-collapse.test.ts`, `tests/projects.test.ts`, `tests/hook-bridge.test.ts`, `vitest.config.mts`. Guidelines: none beyond confirmed lesson L-001 (rules the renderer shows live in `src/shared/` with unit tests) and L-022 (IPC guards in injected services, `index.ts` has no tests).

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Shared rules (`src/shared/tasks.ts`, `sidebarCollapse.ts`, `preferences.ts`) | unit | All branches; 1:1 to spec ACs; edge cases | `tests/scheduled-tasks.test.ts`, `tests/sidebar-collapse.test.ts` | `npx vitest run` |
| Main services (`taskStore.ts`, `scheduler.ts`, `ptyHold.ts`, `pty.ts`) | unit / integration (real sqlite in tmp, fake timers) | Every AC the service owns, failure paths | `tests/task-store.test.ts`, `tests/scheduler-service.test.ts`, `tests/pty-hold.test.ts`, `tests/pty-command.test.ts` | `npx vitest run` |
| IPC wiring (`src/main/index.ts`, `src/shared/types.ts`) | none | build gate + walk | - | `npm run typecheck` |
| React components (`src/renderer/**/*.tsx`, `store.ts`) | none | build gate + walk (repo has no DOM test setup) | - | `npm run typecheck` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | After tasks with unit tests only | `npm test` |
| Build | After type changes, wiring or components | `npm run typecheck && npm test && npm run build` |

---

## Execution Plan

### Phase 1: Shared rules

```
T1 → T2 → T3 → T4
```

### Phase 2: Main services

```
T5 → T6 → T7 → T8
```

### Phase 3: Wiring and screens

```
T9 → T10 → T11 → T12
```

---

## Task Breakdown

### T1: Schedule rules ✅

**What**: Tipos `TaskSchedule`, `ScheduledTask`, `TaskDraft`, `TaskRun` e as funções `nextRunAt(schedule, after)` e `dueAt(task, now)` em hora local.
**Where**: `src/shared/tasks.ts`
**Depends on**: None
**Reuses**: estilo de `src/shared/pomodoro.ts`
**Requirement**: TSK-09, TSK-10, TSK-11, TSK-14, TSK-17, TSK-24

**Done when**:

- [x] Diário: hoje se ainda não passou, senão amanhã; semanal: só dias marcados; uma vez: o instante ou `null` se passado; manual: `null`
- [x] `dueAt` é `null` para tarefa pausada, manual, ou cujo próximo horário depois de `armedAt` ainda não chegou
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(tasks): schedule rules`

---

### T2: Validation and labels ✅

**What**: `validateTask`, `runTitle`, `scheduleLabel`, `sidebarRuns`, `toLocalInput`/`fromLocalInput`.
**Where**: `src/shared/tasks.ts`
**Depends on**: T1
**Reuses**: `src/shared/chats.ts` (ordem de cartões)
**Requirement**: TSK-03, TSK-04, TSK-05, TSK-06, TSK-13, TSK-30, TSK-31

**Done when**:

- [x] Cada mensagem da spec sai na condição dela, e só nela
- [x] Título "<nome> — dd/mm HH:MM" com zeros à esquerda
- [x] Rótulos "Todo dia HH:MM", "Seg, Qua HH:MM", "dd/mm HH:MM", "Manual", "Pausada"
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(tasks): task validation and labels`

---

### T3: Chat destination ✅

**What**: `chatDestination(sessionId, cwd, taskSessions, worktreeOf)`: conversa de tarefa abre a tela da tarefa, as demais a worktree.
**Where**: `src/shared/tasks.ts`
**Depends on**: T2
**Reuses**: `worktreeOf` do store
**Requirement**: TSK-20, TSK-33

**Done when**:

- [x] Sessão em `taskSessions` → `{ kind: 'task', id }`, mesmo com cwd dentro de uma worktree
- [x] Outra sessão → `{ kind: 'worktree', path: worktreeOf(cwd) }`
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(tasks): route task chats to the task screen`

---

### T4: Collapsible sidebar sections ✅

**What**: `Preferences.collapsedSections: SidebarSection[]` com sanitização em `withDefaults`, e `sectionOpen` / `withSectionToggled` em `sidebarCollapse.ts`.
**Where**: `src/shared/sidebarCollapse.ts`
**Depends on**: T3
**Reuses**: `stringList` de `src/shared/preferences.ts`, padrão `projectOpen`
**Requirement**: TSK-25, TSK-26, TSK-27, TSK-28

**Done when**:

- [x] Padrão `[]`; valores fora de `'tasks' | 'projects'` descartados; não-array vira `[]`
- [x] Alternar uma seção não mexe na outra nem nas demais preferências
- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: unit
**Gate**: build

**Commit**: `feat(sidebar): collapsible tasks and projects sections`

---

### T5: Task store ✅

**What**: Migração `scheduled_tasks` + `task_runs` e `TaskStore` (list, get, save com validação e rearm, remove, rearm, pause, setError, addRun, runs, lastRun, sessions).
**Where**: `src/main/services/taskStore.ts`
**Depends on**: None (Phase 1 complete)
**Reuses**: `MIGRATIONS`, `tx` de `src/main/db/index.ts`; padrão de `tests/projects.test.ts` (sqlite em tmp)
**Requirement**: TSK-02, TSK-07, TSK-32, TSK-35, TSK-37

**Done when**:

- [x] Tarefa salva continua depois de reabrir o banco; pasta escolhida não ganha `.git`
- [x] Editar agenda ou reativar arma em `now`; editar só o nome não
- [x] Excluir remove a tarefa e suas execuções
- [x] Gate check passes: `npm test`

**Tests**: integration
**Gate**: quick

**Commit**: `feat(tasks): persist scheduled tasks and runs`

---

### T6: Claude command with prompt ✅

**What**: `PtySpawnRequest.prompt?` e `skipPermissions?`; `claudeCommand` acrescenta `--dangerously-skip-permissions` e `-- '<prompt>'`.
**Where**: `src/main/services/pty.ts`
**Depends on**: T5
**Reuses**: `shellQuote`
**Requirement**: TSK-12, TSK-18, TSK-19

**Done when**:

- [x] Prompt com aspas, `$`, crase e quebra de linha chega intacto (comando avaliado por `sh -c 'printf'`)
- [x] Flag só com `skipPermissions: true`
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(pty): start claude with a first prompt`

---

### T7: Held PTY output ✅

**What**: `PtyHold`: segura a saída de cada PTY (até 512 KB, mais recente) enquanto nenhuma janela ouve; `take()` entrega e passa a enviar direto.
**Where**: `src/main/services/ptyHold.ts`
**Depends on**: T6
**Reuses**: `src/main/services/heldItems.ts`
**Requirement**: TSK-22

**Done when**:

- [x] Saída com a janela fechada chega no `take()` na ordem, cortada nos últimos 512 KB
- [x] Depois do `take()` a saída vai direto; `hold()` volta a segurar; `drop(ptyId)` esquece um PTY encerrado
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(pty): keep terminal output while no window listens`

---

### T8: Scheduler service ✅

**What**: `SchedulerService`: timer até o próximo vencimento (teto 60 s), disparo, pulo quando ocupado, erro de pasta, pausa de "uma vez", notificação de início, `runNow`, `dispose`.
**Where**: `src/main/services/scheduler.ts`
**Depends on**: T7
**Reuses**: `src/main/services/pomodoro.ts`, `tests/pomodoro-service.test.ts` (fake timers)
**Requirement**: TSK-09, TSK-10, TSK-11, TSK-12, TSK-14, TSK-15, TSK-16, TSK-17, TSK-20, TSK-21, TSK-23, TSK-24

**Done when**:

- [x] Cada AC listado com teste de fake timers sobre `TaskStore` real
- [x] Gate check passes: `npm test`

**Tests**: integration
**Gate**: quick

**Commit**: `feat(tasks): scheduler service`

---

### T9: IPC and main wiring ✅

**What**: Canais `tasks:*`, `pty:takeHeld`, eventos `tasks:changed` / `tasks:run`, `dialog:pickFolder(message?)`, `ChatTarget.taskId`, scheduler criado e descartado no `before-quit`, `PtyHold` no lugar do `send('pty:data')`.
**Where**: `src/main/index.ts`
**Depends on**: None (Phase 2 complete)
**Reuses**: `handlers`, `notify`, `openFromNotification`, `HookBridge.live`
**Requirement**: TSK-12, TSK-20, TSK-22

**Done when**:

- [x] Tipos em `src/shared/types.ts` e handlers compilam
- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: none
**Gate**: build

**Commit**: `feat(tasks): wire scheduler and task channels`

---

### T10: Renderer state and routing ✅

**What**: Store com `tasks`, `taskSessions` e `View` task; `features/tasks/actions.ts` (reload, runNow, openTaskRun, listener `tasks:run`, `pty:takeHeld` no início); `openChat` e `openAttentionChat` via `chatDestination`.
**Where**: `src/renderer/src/features/tasks/actions.ts`
**Depends on**: T9
**Reuses**: `openTerminal`, `addTerminal`, `chatDestination`
**Requirement**: TSK-22, TSK-23, TSK-33

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: none
**Gate**: build

**Commit**: `feat(tasks): renderer task state and chat routing`

---

### T11: Tasks section in the sidebar ✅

**What**: `TaskSection` acima de "Projetos" (cabeçalho no estilo do print, chevron, "+", linhas com rótulo da agenda, 3 execuções, "Ver todas", vazio) e título "Projetos" minimizável.
**Where**: `src/renderer/src/features/tasks/TaskSection.tsx`
**Depends on**: T10
**Reuses**: `ChatList` markup, `IconButton`, `sectionOpen`, `scheduleLabel`, `sidebarRuns`
**Requirement**: TSK-25, TSK-26, TSK-27, TSK-29, TSK-30, TSK-31, TSK-34

**Done when**:

- [x] Seção desenhada como `.specs/features/scheduled-tasks/captures/sidebar-current.png` no cabeçalho
- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: none
**Gate**: build

**Commit**: `feat(tasks): tasks section in the sidebar`

---

### T12: Task screen and form ✅

**What**: `TaskView` com `TaskForm` (nome, pasta via seletor, prompt, agenda, sem-permissão, ativa, salvar, rodar agora, excluir), último erro, todas as execuções e `TerminalArea`.
**Where**: `src/renderer/src/features/tasks/TaskView.tsx`
**Depends on**: T11
**Reuses**: `TerminalArea`, `Button`, `dialog:confirm`
**Requirement**: TSK-01, TSK-02, TSK-08, TSK-21, TSK-23, TSK-32, TSK-35, TSK-36

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: none
**Gate**: build

**Commit**: `feat(tasks): task screen with form and runs`

---

## Checks

**C1** - "Nova tarefa" no cabeçalho "Tarefas" abre o formulário com Nome, Pasta, Prompt, Agenda, "Rodar sem pedir permissão" desmarcado e "Ativa" marcado (TSK-01, AC 1)
Proof: `walk - "+" em Tarefas mostra o formulário com os seis campos e os padrões`

**C2** - Uma pasta salva como tarefa não ganha `.git` (TSK-02, AC 2)
Proof: `npx vitest run tests/task-store.test.ts -t "no git init"`

**C3** - Nome vazio, só espaços ou com 61 caracteres é recusado com "Nome deve ter de 1 a 60 caracteres"; 60 passa (TSK-03, AC 3)
Proof: `npx vitest run tests/scheduled-tasks.test.ts -t "validate name"`

**C4** - Prompt vazio ou com 20001 caracteres é recusado com "Prompt deve ter de 1 a 20000 caracteres"; 20000 passa (TSK-04, AC 4)
Proof: `npx vitest run tests/scheduled-tasks.test.ts -t "validate prompt"`

**C5** - Pasta inexistente é recusada com "Pasta não encontrada" (TSK-05, AC 5)
Proof: `npx vitest run tests/scheduled-tasks.test.ts -t "validate folder"`

**C6** - Semanal sem dia, horário 24:00 ou "uma vez" no passado são recusados com "Agenda inválida" (TSK-06, AC 6)
Proof: `npx vitest run tests/scheduled-tasks.test.ts -t "validate schedule"`

**C7** - Tarefa salva continua na lista depois de reabrir o banco, com todos os campos (TSK-07, AC 7)
Proof: `npx vitest run tests/task-store.test.ts -t "persists"`

**C8** - Clicar numa tarefa abre a tela dela com o formulário preenchido (TSK-08, AC 8)
Proof: `walk - clique na tarefa mostra a tela com nome, pasta, prompt e agenda salvos`

**C9** - Tarefa diária 18:00 dispara às 18:00 de dois dias seguidos e não antes (TSK-09, disparo AC 1)
Proof: `npx vitest run tests/scheduler-service.test.ts -t "daily"`

**C10** - Tarefa Seg/Qua 09:00 dispara segunda e quarta, não terça (TSK-10, disparo AC 2)
Proof: `npx vitest run tests/scheduler-service.test.ts -t "weekly"`

**C11** - Tarefa "uma vez" dispara no instante e não de novo (TSK-11, disparo AC 3)
Proof: `npx vitest run tests/scheduler-service.test.ts -t "once fires"`

**C12** - O disparo abre o Claude na pasta da tarefa com o prompt como argumento (TSK-12, disparo AC 4)
Proof: `npx vitest run tests/pty-command.test.ts -t "prompt"`

**C13** - Título da conversa: "Relatório — 05/03 09:07" para 5 de março 09:07 local (TSK-13, disparo AC 5)
Proof: `npx vitest run tests/scheduled-tasks.test.ts -t "run title"`

**C14** - Com três horários perdidos, ao iniciar o serviço a tarefa dispara exatamente uma vez (TSK-14, disparo AC 6)
Proof: `npx vitest run tests/scheduler-service.test.ts -t "catch-up"`

**C15** - Com a última execução `running` ou `waiting`, o horário não abre conversa e notifica "<nome> ainda em execução — horário pulado"; com `idle` abre (TSK-15, disparo AC 7)
Proof: `npx vitest run tests/scheduler-service.test.ts tests/scheduled-tasks.test.ts -t "busy"`

**C16** - Depois de disparar, a tarefa "uma vez" fica pausada (TSK-16, disparo AC 8)
Proof: `npx vitest run tests/scheduler-service.test.ts -t "once pauses"`

**C17** - Tarefa pausada não dispara no horário (TSK-17, disparo AC 9)
Proof: `npx vitest run tests/scheduler-service.test.ts -t "paused"`

**C18** - Com "Rodar sem pedir permissão" o comando tem `--dangerously-skip-permissions` (TSK-18, disparo AC 10)
Proof: `npx vitest run tests/pty-command.test.ts -t "skip permissions on"`

**C19** - Sem a opção o comando não tem `--dangerously-skip-permissions` (TSK-19, disparo AC 11)
Proof: `npx vitest run tests/pty-command.test.ts -t "skip permissions off"`

**C20** - Disparo pela agenda notifica "Tarefa iniciada: <nome>" com clique para a conversa; "Rodar agora" não notifica (TSK-20, disparo AC 12)
Proof: `npx vitest run tests/scheduler-service.test.ts -t "start notification"`

**C21** - Pasta sumida: sem conversa, notificação "<nome>: pasta não encontrada" e `lastError` com a mesma mensagem (TSK-21, disparo AC 13)
Proof: `npx vitest run tests/scheduler-service.test.ts -t "missing folder"`

**C22** - Saída produzida sem janela ouvindo é entregue em ordem ao reabrir (TSK-22, disparo AC 14)
Proof: `npx vitest run tests/pty-hold.test.ts -t "held output"`

**C23** - "Rodar agora" abre conversa em tarefa pausada e em manual, com foco na tela da tarefa (TSK-23, rodar agora AC 1)
Proof: `npx vitest run tests/scheduler-service.test.ts -t "run now"`

**C24** - Tarefa manual nunca vence sozinha, mesmo depois de dias (TSK-24, rodar agora AC 2)
Proof: `npx vitest run tests/scheduled-tasks.test.ts -t "manual"`

**C25** - Minimizar "Projetos" o marca recolhido e mantém as demais preferências (TSK-25, minimizar AC 1)
Proof: `npx vitest run tests/sidebar-collapse.test.ts -t "collapse projects section"`

**C26** - Clicar de novo em "Projetos" o mostra (TSK-26, minimizar AC 2)
Proof: `npx vitest run tests/sidebar-collapse.test.ts -t "expand projects section"`

**C27** - "Tarefas" alterna sem mexer em "Projetos" (TSK-27, minimizar AC 3)
Proof: `npx vitest run tests/sidebar-collapse.test.ts -t "tasks section"`

**C28** - `collapsedSections` salvo volta igual; valores desconhecidos e não-array são descartados (TSK-28, minimizar AC 4)
Proof: `npx vitest run tests/sidebar-collapse.test.ts -t "collapsed sections preferences"`

**C29** - Seção "Tarefas" acima de "Projetos" com cabeçalho no estilo do print (TSK-29, minimizar AC 5)
Proof: browser captures/sidebar-current.running.png

**C30** - Rótulos "Todo dia 18:00", "Seg, Qua 09:00", "30/11 14:00", "Manual", "Pausada" (TSK-30, lista AC 1)
Proof: `npx vitest run tests/scheduled-tasks.test.ts -t "schedule label"`

**C31** - Com 5 execuções a barra mostra as 3 mais novas, mais nova primeiro, e `more`; com 3, sem `more` (TSK-31, lista AC 2)
Proof: `npx vitest run tests/scheduled-tasks.test.ts -t "sidebar runs"`

**C32** - Execuções de uma tarefa voltam todas, mais nova primeiro, sem as de outra tarefa (TSK-32, lista AC 3)
Proof: `npx vitest run tests/task-store.test.ts -t "runs newest first"`

**C33** - Conversa de tarefa abre a tela da tarefa; outras abrem a worktree (TSK-33, lista AC 4)
Proof: `npx vitest run tests/scheduled-tasks.test.ts -t "chat destination"`

**C34** - Sem tarefas a seção mostra "Nenhuma tarefa. Use + para agendar um prompt." (TSK-34, lista AC 5)
Proof: `walk - perfil novo mostra o texto vazio na seção Tarefas`

**C35** - Salvar com "Ativa" desmarcado deixa a tarefa pausada e sem disparo (TSK-35, pausar AC 1)
Proof: `npx vitest run tests/task-store.test.ts -t "deactivate"`

**C36** - "Excluir tarefa" pede "Excluir a tarefa <nome>? As conversas já criadas continuam no Claude." (TSK-36, pausar AC 2)
Proof: `npx vitest run tests/scheduled-tasks.test.ts -t "delete confirm"`

**C37** - Excluir remove a tarefa e suas execuções; o agendador não a dispara mais (TSK-37, pausar AC 3)
Proof: `npx vitest run tests/task-store.test.ts -t "remove"`

**C38** - Prompt com aspas, `$`, crase e quebra de linha chega ao Claude exatamente como digitado (edge case 4)
Proof: `npx vitest run tests/pty-command.test.ts -t "prompt quoting"`

**C39** - Editar o horário arma de novo: nenhum disparo pelo horário antigo (edge case 1)
Proof: `npx vitest run tests/task-store.test.ts -t "edit rearms"`

**C40** - Diária criada às 19:00 para 18:00 dispara só amanhã 18:00 (edge case 2)
Proof: `npx vitest run tests/scheduled-tasks.test.ts -t "next run"`

**C42** - Uma tarefa "Uma vez" já disparada salva uma renomeação mantendo a data; uma data nova no passado e uma tarefa nova com data passada são recusadas com "Agenda inválida" (TSK-38, criar AC 9)
Proof: `npx vitest run tests/task-store.test.ts -t "fired once"`

**C43** - Com "Notificações" desligado: nenhuma notificação de início, pulo ou pasta sumida; a execução acontece e o erro fica na tarefa (TSK-39, disparo AC 15)
Proof: `npx vitest run tests/scheduler-service.test.ts -t "notifications off"`

**C41** - No app: tarefa para daqui 1 minuto abre a conversa "<nome> — dd/mm HH:MM" com o prompt enviado; "Rodar agora" abre outra; as duas seções minimizadas continuam assim depois de reiniciar (P1 Independent Tests)
Proof: `walk - criar tarefa, esperar o minuto, Rodar agora, minimizar as seções, reiniciar`

---

## Handoff

**Settled mid-build:** Sub-agent offer made with the tasks; user answered only "Aprovo" - executing inline (no batch workers).
**Dispatched:** Verifier round 1 and screens sub-agent round 1, both over `HEAD` after commit "docs(scheduled-tasks): record proofs" (code at f54a35d, diff ef8bfbc..HEAD) - both returned: screens round 1 matches; Verifier FAIL with 6 findings, 3/3 mutations killed
**Walked:** 2026-11-27, dev app from this worktree (`npx electron-vite dev --remoteDebuggingPort 9355`) with `IAIDE_USER_DATA=/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/cfbf24c0-1ae4-4e46-85b4-fa521620a525/scratchpad/iaide-data` (fresh profile, no projects), driven over CDP by `/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/cfbf24c0-1ae4-4e46-85b4-fa521620a525/scratchpad/walk/cdp.mjs`; screenshots in that `walk/` folder. Fresh profile: sidebar shows "Tarefas" with chevron and "+" above "Projetos", text "Nenhuma tarefa. Use + para agendar um prompt." (`walk/0-start.png`, C34). "+" in Tarefas → "Nova tarefa" form with Nome, Pasta + "Escolher pasta", Prompt, Agenda (Todo dia 18:00), "Rodar sem pedir permissão" unchecked, "Ativa" checked, Salvar (`walk/1-new-form.png`, C1); Salvar with empty fields → "Nome deve ter de 1 a 60 caracteres". Task "Teste walk" created through `tasks:save` (the folder picker is a native dialog CDP cannot drive) in this worktree, prompt "Responda apenas: ok", "Uma vez" at 18:07; sidebar row "Teste walk 27/11 18:07"; click on the row → its screen with the form filled (C8). View switched to Visão geral; at 18:07:00 the scheduler opened a chat without leaving the view; run titled "Teste walk — 27/11 18:07", task turned "Pausada"; its sidebar card opens the task screen with the terminal showing "❯ Responda apenas: ok" and Claude's "ok" (`walk/2-run.png`). "Rodar agora" on the paused task → second chat, focused on the task screen. Both section titles clicked → `collapsedSections` = tasks, projects, lists hidden, headers kept (`walk/3-minimized.png`). App killed; a daily 18:00 task "Catch-up walk" inserted in `index.db` with `armed_at` three days back; app relaunched at 18:08 → both sections still minimized, exactly one run "Catch-up walk — 27/11 18:08" (`walk/4-after-restart.png`); its card opens the task screen whose terminal shows the whole output Claude printed before the window listened ("recuperado", `walk/5-catchup-held.png`). Sidebar dragged to 408 px (the capture's width) on Visão geral → `captures/sidebar-current.running.png` (top 408×154) and `walk/7-sidebar-408.png`. "Excluir tarefa" opened the native confirm, which CDP cannot read or answer (no screen-recording or accessibility permission here): C36's text and Cancel were not seen in the walk. To reach the states: same profile folder, Tarefas section expanded, tasks "Catch-up walk" and "Teste walk".

---

## Phase Execution Map

```
Phase 1 → Phase 2 → Phase 3

Phase 1:  T1 → T2 → T3 → T4
Phase 2:  T5 → T6 → T7 → T8
Phase 3:  T9 → T10 → T11 → T12
```
