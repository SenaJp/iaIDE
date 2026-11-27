# scheduled-tasks proofs

**HEAD**: 8cd8dcd
**Tree**: clean
**Result**: 45 pass, 0 fail; mutations 3 killed, 0 not

| Check | Proof | Ran | Passed | Result |
| --- | --- | --- | --- | --- |
| C1 | `walk - "+" em Tarefas mostra o formulário com os seis campos e os padrões` | - | - | pass (Walked) |
| C2 | `npx vitest run tests/task-store.test.ts -t "no git init"` | 1 | 1 | pass |
| C3 | `npx vitest run tests/scheduled-tasks.test.ts -t "validate name"` | 1 | 1 | pass |
| C4 | `npx vitest run tests/scheduled-tasks.test.ts -t "validate prompt"` | 1 | 1 | pass |
| C5 | `npx vitest run tests/scheduled-tasks.test.ts -t "validate folder"` | 1 | 1 | pass |
| C6 | `npx vitest run tests/scheduled-tasks.test.ts -t "validate schedule"` | 1 | 1 | pass |
| C7 | `npx vitest run tests/task-store.test.ts -t "persists"` | 1 | 1 | pass |
| C8 | `walk - clique na tarefa mostra a tela com nome, pasta, prompt e agenda salvos` | - | - | pass (Walked) |
| C9 | `npx vitest run tests/scheduler-service.test.ts -t "daily"` | 1 | 1 | pass |
| C10 | `npx vitest run tests/scheduler-service.test.ts -t "weekly"` | 1 | 1 | pass |
| C11 | `npx vitest run tests/scheduler-service.test.ts -t "once fires"` | 1 | 1 | pass |
| C12 | `npx vitest run tests/pty-command.test.ts -t "prompt"` | 4 | 4 | pass |
| C13 | `npx vitest run tests/scheduled-tasks.test.ts -t "run title"` | 1 | 1 | pass |
| C14 | `npx vitest run tests/scheduler-service.test.ts -t "catch-up"` | 1 | 1 | pass |
| C15 | `npx vitest run tests/scheduler-service.test.ts tests/scheduled-tasks.test.ts -t "busy"` | 2 | 2 | pass |
| C16 | `npx vitest run tests/scheduler-service.test.ts -t "once pauses"` | 1 | 1 | pass |
| C17 | `npx vitest run tests/scheduler-service.test.ts -t "paused"` | 2 | 2 | pass |
| C18 | `npx vitest run tests/pty-command.test.ts -t "skip permissions on"` | 1 | 1 | pass |
| C19 | `npx vitest run tests/pty-command.test.ts -t "skip permissions off"` | 1 | 1 | pass |
| C20 | `npx vitest run tests/scheduler-service.test.ts -t "start notification"` | 1 | 1 | pass |
| C21 | `npx vitest run tests/scheduler-service.test.ts -t "missing folder"` | 3 | 3 | pass |
| C22 | `npx vitest run tests/pty-hold.test.ts -t "held output"` | 1 | 1 | pass |
| C23 | `npx vitest run tests/scheduler-service.test.ts -t "run now"` | 3 | 3 | pass |
| C24 | `npx vitest run tests/scheduled-tasks.test.ts -t "manual"` | 2 | 2 | pass |
| C25 | `npx vitest run tests/sidebar-collapse.test.ts -t "collapse projects section"` | 1 | 1 | pass |
| C26 | `npx vitest run tests/sidebar-collapse.test.ts -t "expand projects section"` | 1 | 1 | pass |
| C27 | `npx vitest run tests/sidebar-collapse.test.ts -t "tasks section"` | 1 | 1 | pass |
| C28 | `npx vitest run tests/sidebar-collapse.test.ts -t "collapsed sections preferences"` | 1 | 1 | pass |
| C29 | `browser captures/sidebar-current.running.png` | - | - | pass |
| C30 | `npx vitest run tests/scheduled-tasks.test.ts -t "schedule label"` | 1 | 1 | pass |
| C31 | `npx vitest run tests/scheduled-tasks.test.ts -t "sidebar runs"` | 1 | 1 | pass |
| C32 | `npx vitest run tests/task-store.test.ts -t "runs newest first"` | 1 | 1 | pass |
| C33 | `npx vitest run tests/scheduled-tasks.test.ts -t "chat destination"` | 4 | 4 | pass |
| C34 | `walk - perfil novo mostra o texto vazio na seção Tarefas` | - | - | pass (Walked) |
| C35 | `npx vitest run tests/task-store.test.ts -t "deactivate"` | 1 | 1 | pass |
| C36 | `npx vitest run tests/scheduled-tasks.test.ts -t "delete confirm"` | 1 | 1 | pass |
| C37 | `npx vitest run tests/task-store.test.ts -t "remove"` | 1 | 1 | pass |
| C38 | `npx vitest run tests/pty-command.test.ts -t "prompt quoting"` | 1 | 1 | pass |
| C39 | `npx vitest run tests/task-store.test.ts -t "edit rearms"` | 1 | 1 | pass |
| C40 | `npx vitest run tests/scheduled-tasks.test.ts -t "next run"` | 6 | 6 | pass |
| C42 | `npx vitest run tests/task-store.test.ts -t "fired once"` | 1 | 1 | pass |
| C43 | `npx vitest run tests/scheduler-service.test.ts -t "notifications off"` | 1 | 1 | pass |
| C41 | `walk - criar tarefa, esperar o minuto, Rodar agora, minimizar as seções, reiniciar` | - | - | pass (Walked) |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |

## Mutations

| Mutation | Location | Killed |
| --- | --- | --- |
| C14 catch-up rearms to the missed time instead of now (fires once per missed time) | `src/main/services/scheduler.ts:85` | yes |
| C9/C40 next run strictly after -> at or after (refires the instant just run) | `src/shared/tasks.ts:59` | yes |
| C35 reactivating a paused task no longer rearms (old missed time fires on reactivation) | `src/main/services/taskStore.ts:69` | yes |
