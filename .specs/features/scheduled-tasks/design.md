# Scheduled Tasks Design

**Spec**: `.specs/features/scheduled-tasks/spec.md`
**Status**: Approved (architecture approved with the plan, 2026-11-27)

---

## Architecture Overview

O agendador vive no processo main, onde os timers seguem com a janela fechada (mesmo padrão do `PomodoroService`). Cada disparo abre um PTY com `claude --session-id <id> --settings <hooks> '<prompt>'`, grava o título da conversa em `chat_meta`, registra a execução em `task_runs` e avisa o renderer, que adota o terminal. Toda regra de agenda, validação e rótulo é função pura em `src/shared/tasks.ts` (L-001).

```mermaid
sequenceDiagram
    participant S as SchedulerService (main)
    participant T as TaskStore (sqlite)
    participant P as PtyService
    participant Q as Queries (chat_meta)
    participant R as Renderer
    S->>T: list() / dueAt(task, now)
    alt pasta sumiu
        S->>T: setError + rearm
        S-->>R: notify "<nome>: pasta não encontrada"
    else execução anterior running/waiting
        S->>T: rearm
        S-->>R: notify "<nome> ainda em execução — horário pulado"
    else
        S->>P: spawn {cwd, mode:new, prompt, skipPermissions}
        S->>Q: rename(sessionId, "<nome> — dd/mm HH:MM")
        S->>T: addRun + rearm (+ pause when once)
        S-->>R: tasks:run {taskId, pty, focus}
        S-->>R: notify "Tarefa iniciada: <nome>" (só agenda)
    end
```

**Armar em vez de "última verificação".** Cada tarefa guarda `armedAt`: o instante a partir do qual a agenda conta. Vence quando `nextRunAt(schedule, armedAt) <= now`. Disparo, pulo, erro, edição de agenda e reativação fazem `armedAt = now`. Isso dá, com uma regra só: catch-up de exatamente 1 disparo ao abrir o app (TSK-14), nenhum disparo pelo horário antigo depois de editar (edge case 1), nenhum disparo acumulado de quando estava pausada, e sono do Mac tratado como app fechado.

O timer dorme até o próximo vencimento, com teto de 60 s (relógio mudou, Mac dormiu) e é re-armado a cada mudança.

---

## Code Reuse Analysis

### Existing Components to Leverage

| Component | Location | How to Use |
| --------- | -------- | ---------- |
| `PomodoroService` | `src/main/services/pomodoro.ts` | Padrão do `SchedulerService`: deps injetadas, `setTimeout`, `dispose()` |
| `HeldItems` | `src/main/services/heldItems.ts` | Padrão do `PtyHold`: segura enquanto ninguém ouve, entrega no `take()` |
| `claudeCommand`, `shellQuote` | `src/main/services/pty.ts` | Ganham prompt e `--dangerously-skip-permissions` |
| `Queries.rename` | `src/main/services/queries.ts:95` | Título da conversa (`chat_meta.title`), igual ao renomear manual |
| `HookBridge.live` | `src/main/services/hookBridge.ts` | `isBusy`: estado da sessão da última execução |
| `notify` + `openFromNotification` | `src/main/index.ts:110`, `src/main/services/notifyClick.ts` | Notificação de início; clique abre a conversa |
| `MIGRATIONS`, `tx` | `src/main/db/index.ts` | Tabelas `scheduled_tasks` e `task_runs` |
| `sidebarCollapse.ts`, `withDefaults` | `src/shared/` | `collapsedSections` nas Preferências |
| `TerminalArea` | `src/renderer/src/features/terminal/TerminalArea.tsx` | Terminais da tela da tarefa (`cwd = task.cwd`) |
| `chatCard` look / `ChatList` markup | `src/renderer/src/features/sidebar/ChatList.tsx` | Cartões das execuções |
| `dialog:pickFolder` | `src/main/index.ts:421` | Ganha parâmetro `message` |

### Integration Points

| System | Integration Method |
| ------ | ------------------ |
| IPC | `IpcApi`: `tasks:list`, `tasks:save`, `tasks:delete`, `tasks:runNow`, `tasks:runs`, `tasks:sessions`, `pty:takeHeld`; `IpcEvents`: `tasks:changed`, `tasks:run` |
| SQLite | Migração nova, tabelas do usuário (fora do rebuild do índice) |
| Preferences | `collapsedSections: SidebarSection[]` |
| Renderer view | `View` ganha `{ kind: 'task'; id: string }` |
| Notificação → conversa | `ChatTarget` ganha `taskId?`; `chatDestination` decide tela da tarefa ou worktree |

---

## Components

### Agenda e regras (`src/shared/tasks.ts`)

- **Purpose**: Regras puras de agenda, validação, rótulos e destino de conversa.
- **Interfaces**:
  - `nextRunAt(schedule: TaskSchedule, after: number): number | null` - primeiro horário estritamente depois de `after` (hora local); `null` para manual e "uma vez" passado.
  - `dueAt(task: ScheduledTask, now: number): number | null` - horário vencido se `active` e `nextRunAt(schedule, armedAt) <= now`.
  - `validateTask(draft: TaskDraft, now: number, dirExists: (p: string) => boolean): string | null` - mensagem da spec ou `null`.
  - `runTitle(name: string, at: number): string` - `"<nome> — dd/mm HH:MM"`.
  - `scheduleLabel(task): string` - "Todo dia 18:00", "Seg, Qua 09:00", "30/11 14:00", "Manual", "Pausada".
  - `sidebarRuns(runs: TaskRun[], limit = 3): { shown: TaskRun[]; more: boolean }` - mais nova primeiro.
  - `chatDestination(sessionId, cwd, taskSessions, worktreeOf): { kind: 'task'; id } | { kind: 'worktree'; path }`.
  - `toLocalInput(ms)` / `fromLocalInput(s)` - campo `datetime-local`.

### TaskStore (`src/main/services/taskStore.ts`)

- **Purpose**: CRUD de tarefas e execuções no sqlite.
- **Interfaces**: `list()`, `get(id)`, `save(draft, now)` (valida; arma em criação, troca de agenda e reativação), `remove(id)`, `rearm(id, now)`, `pause(id)`, `setError(id, msg|null)`, `addRun(taskId, sessionId, title, at)`, `runs(taskId)`, `lastRun(taskId)`, `sessions(): Record<sessionId, taskId>`.
- **Dependencies**: `Db`, `dirExists`.

### SchedulerService (`src/main/services/scheduler.ts`)

- **Purpose**: Decide e executa disparos.
- **Interfaces**: `start()`, `changed()` (re-arma timer), `runNow(id)`, `dispose()`.
- **Dependencies**: `{ now, store, dirExists, isBusy(sessionId), launch(task, title) → { sessionId, pty }, notify(title, body, onClickSession?), emit(taskId, pty, focus), changed() }`.

### PtyHold (`src/main/services/ptyHold.ts`)

- **Purpose**: Guarda a saída dos PTYs enquanto nenhuma janela ouve (TSK-22), até 512 KB por PTY.
- **Interfaces**: `push(ptyId, data)`, `take(): Record<string, string>`, `hold()`, `drop(ptyId)`.

### PtyService (modify `src/main/services/pty.ts`)

- `PtySpawnRequest` ganha `prompt?: string` e `skipPermissions?: boolean`; `claudeCommand` acrescenta `--dangerously-skip-permissions` e `-- '<prompt>'`.

### Renderer

- `src/renderer/src/features/tasks/actions.ts` - `reloadTasks`, `runTaskNow`, `openTaskRun`, listener `tasks:run`.
- `src/renderer/src/features/tasks/TaskSection.tsx` - cabeçalho "Tarefas" (chevron, +), linhas, 3 execuções, "Ver todas", vazio.
- `src/renderer/src/features/tasks/TaskView.tsx` - formulário (`TaskForm`), lista completa de execuções, último erro, `TerminalArea`.
- `src/renderer/src/features/tasks/TaskForm.tsx` - campos, validação vinda do main.
- `Sidebar.tsx` - `TaskSection` acima; título "Projetos" vira botão de minimizar.
- `store.ts` - `tasks`, `taskSessions`, `View` task.
- `sessionMenu.openChat` e `openAttentionChat` passam por `chatDestination`.

---

## Data Models

```typescript
type TaskSchedule =
  | { kind: 'daily'; time: string }              // "HH:MM"
  | { kind: 'weekly'; days: number[]; time: string } // 0=Dom..6=Sáb
  | { kind: 'once'; at: number }                 // epoch ms
  | { kind: 'manual' }

interface ScheduledTask {
  id: string
  name: string
  cwd: string
  prompt: string
  schedule: TaskSchedule
  skipPermissions: boolean
  active: boolean
  createdAt: number
  armedAt: number
  lastError: string | null
}
type TaskDraft = Omit<ScheduledTask, 'id' | 'createdAt' | 'armedAt' | 'lastError'> & { id?: string }

interface TaskRun { taskId: string; sessionId: string; title: string; startedAt: number }
type SidebarSection = 'tasks' | 'projects'
```

```sql
CREATE TABLE scheduled_tasks (id TEXT PRIMARY KEY, name TEXT NOT NULL, cwd TEXT NOT NULL, prompt TEXT NOT NULL,
  schedule TEXT NOT NULL, skip_permissions INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL, armed_at INTEGER NOT NULL, last_error TEXT);
CREATE TABLE task_runs (session_id TEXT PRIMARY KEY, task_id TEXT NOT NULL REFERENCES scheduled_tasks(id) ON DELETE CASCADE,
  title TEXT NOT NULL, started_at INTEGER NOT NULL);
CREATE INDEX task_runs_task ON task_runs(task_id, started_at);
```

---

## Error Handling Strategy

| Error Scenario | Handling | User Impact |
| -------------- | -------- | ----------- |
| Draft inválido | `TaskStore.save` lança a mensagem da spec | Mensagem no formulário |
| Pasta sumiu no disparo | `setError`, rearm, sem spawn | Notificação + erro na tela da tarefa |
| Spawn falha (claude ausente etc.) | `setError(mensagem)`, rearm | Erro na tela da tarefa |
| Execução anterior ocupada | rearm, sem spawn | Notificação "horário pulado" |
| Schedule JSON corrompido no banco | Linha tratada como manual e pausada | Tarefa aparece "Pausada" |

---

## Risks & Concerns

| Concern | Location (file:line) | Impact | Mitigation |
| ------- | -------------------- | ------ | ---------- |
| `--dangerously-skip-permissions` mostra um aviso de confirmação na primeira vez | Claude Code | Execução fica parada esperando | Aceito uma vez pelo usuário; documentado no hint do checkbox |
| Diálogo "trust this folder" em pasta nova | Claude Code | Primeira execução espera | Fora de escopo (spec); hint "rode uma vez com Rodar agora" |
| Saída do PTY perdida com a janela fechada | `src/main/index.ts:305` | Terminal vazio ao reabrir | `PtyHold` (T7) |
| `openChat` assume worktree | `src/renderer/src/features/sessions/sessionMenu.ts:28` | Conversa de tarefa fora de projeto cai em "Worktree não encontrada" | `chatDestination` (T4) |
| `index.ts` sem testes | `src/main/index.ts` | Regras no wiring escapam do teste | Toda regra em serviço injetado (L-022) |
| Prompt com aspas/`$`/quebras | shell `-c` | Prompt corrompido | `shellQuote` + teste (T6) |

---

## Tech Decisions

| Decision | Choice | Rationale |
| -------- | ------ | --------- |
| Onde roda o agendador | Main process, `setTimeout` com teto de 60 s | Segue com a janela fechada; sono e mudança de relógio corrigidos no próximo tick |
| Catch-up | `armedAt` por tarefa | Uma regra cobre catch-up 1x, edição e reativação |
| Título | `chat_meta.title` gravado no spawn + `task_runs.title` | Cartão tem título antes do transcript ser indexado |
| Destino da conversa | `taskSessions` (sessionId → taskId) no store | Notificações de espera de conversas de tarefa abrem a tela certa |
