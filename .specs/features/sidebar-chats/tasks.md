# Sidebar Chats Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: inline - background flag indexed like `pr_url` (parser meta → `sessions` column, index version bump); sidebar filter in `Queries.listSessions`; tab rebind rule as a pure function next to `stateFor`; chat list assembly and card display rules in pure `src/shared/chats.ts` (L-001); quick chat path and menu item in shared builders
**Status**: Done
**Approved**: 2026-11-06 - user: "sim"
**Mutations**: 3
**Build**: `npm run typecheck`; `npm run build`

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec. Guidelines found: none - strong defaults applied. Samples: `tests/indexer.test.ts`, `tests/hook-bridge.test.ts`, `tests/menus.test.ts`, `tests/attention.test.ts`, `tests/project-pin.test.ts`, `vitest.config.mts`. Confirmed lesson L-001 applied: chat list assembly, card status and the quick chat path live in pure shared functions with unit tests.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Transcript parser and indexer (`src/main/services/transcripts`) | unit | bg flag set, `agent-name` alone not flagged, version bump rebuild | `tests/indexer.test.ts` | `npx vitest run` |
| Queries (`src/main/services/queries.ts`) | unit | sidebar filter excludes bg and empty, default list keeps bg flagged | `tests/indexer.test.ts` | `npx vitest run` |
| Hook rebind rule (`src/main/services/hookBridge.ts`) | unit | every source and event, same and other session | `tests/hook-bridge.test.ts` | `npx vitest run` |
| Shared view rules (`src/shared/chats.ts`, `src/shared/projects.ts`, `src/shared/menus.ts`) | unit | 1:1 to QC-01..04, BG-03, CARD-03..07, CARD-09 and edge cases | `tests/*.test.ts` | `npx vitest run` |
| IPC wiring (`src/main/index.ts`, `src/shared/types.ts`) | none | build gate only | - | `npm run typecheck` |
| React components (`src/renderer/**/*.tsx`) | none | build gate + walk (repo has no DOM test setup) | - | `npm run typecheck` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | After tasks with unit tests only | `npm test` |
| Full | After tasks with e2e/integration tests | `npm test` |
| Build | After type changes, IPC wiring or components | `npm run typecheck && npm test` |

---

## Execution Plan

### Phase 1: Index, rules and sidebar

```
T1 → T2 → T3 → T4 → T5 → T6 → T7 → T8
```

---

## Task Breakdown

### T1: Index background sessions

**What**: Parser sets `meta.background` on a line with `sessionKind: "bg"`; migration `ALTER TABLE sessions ADD COLUMN background INTEGER NOT NULL DEFAULT 0`; indexer upsert keeps `background = MAX(background, excluded.background)`; `INDEX_VERSION` 2 → 3.
**Where**: `src/main/services/transcripts/parser.ts`, `src/main/services/transcripts/indexer.ts`, `src/main/db/index.ts`
**Depends on**: None
**Reuses**: `pr_url` meta path, `ensureVersion`
**Requirement**: BG-01, BG-06

**Done when**:

- [x] `tests/indexer.test.ts` covers a bg transcript flagged (marker on a later line, incremental pass), a transcript with only `agent-name` not flagged, a version bump re-indexing an old bg session as flagged
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: unit
**Gate**: build

---

### T2: Sidebar filter in the sessions list

**What**: `SessionSummary.background: boolean`; `listSessions(roots, limit, pinnedFirst, sidebar)` with `sidebar` excluding `background = 1` and `prompt_count = 0`; `sessions:list` filter gains `sidebar?: boolean`, passed by the handler.
**Where**: `src/main/services/queries.ts`, `src/shared/types.ts`, `src/main/index.ts`
**Depends on**: T1
**Reuses**: `pinnedFirst` option
**Requirement**: BG-02, BG-04

**Done when**:

- [x] `tests/indexer.test.ts` covers sidebar list without the bg and the empty session (limit applied after the filter), default list with the bg session and `background: true`
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: unit
**Gate**: build

---

### T3: Tab rebind only on clear or resume

**What**: Pure `rebindsTab(ev)`: true only for `SessionStart` with `source` "clear" or "resume"; the bridge callback in main rebinds the PTY only when it holds.
**Where**: `src/main/services/hookBridge.ts`, `src/main/index.ts`
**Depends on**: T2
**Reuses**: `stateFor`
**Requirement**: BG-05

**Done when**:

- [x] `tests/hook-bridge.test.ts` covers clear and resume rebinding, startup and compact not, PreToolUse/Stop/Notification/UserPromptSubmit not
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: unit
**Gate**: build

---

### T4: Chat list and card rules

**What**: Pure `chatEntries(...)` (indexed sessions + open tabs, visibility via `chatVisible`, `sortChats`, open tab without transcript as "Nova conversa"/newest) and `chatCard(chat, live, activePty)` returning status label and tone, time text, edge tone and active flag.
**Where**: `src/shared/chats.ts`
**Depends on**: T3
**Reuses**: `chatVisible`, `sortChats`, `chatBadge`, `pendingOf` in `src/shared/attention.ts`; `STATE_LABEL` labels
**Requirement**: BG-03, CARD-03, CARD-04, CARD-05, CARD-06, CARD-07, CARD-09

**Done when**:

- [x] `tests/chat-cards.test.ts` covers open tab without prompt listed, each status (waiting over running, unread, running with/without tool, open idle "Parado", exited open/closed, closed none), time "nova" vs relative, edge per state, active tab
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T5: Chat cards in the sidebar

**What**: `ChatList` queries with `sidebar: true`, builds entries with `chatEntries`, renders each as a card (title `line-clamp-2`, status/time line, state edge, active highlight) with the current hover pin/delete, double-click rename and context menu.
**Where**: `src/renderer/src/features/sidebar/ChatList.tsx`
**Depends on**: T4
**Reuses**: `ChatAction`, `openChatMenu`, `ago`
**Requirement**: BG-02, BG-03, CARD-01, CARD-02, CARD-08, CARD-09

**Done when**:

- [x] Walk: cards with 2-line titles, status line per state, hover actions; bg and empty sessions absent
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T6: Background tag in the Sessions panel

**What**: `SessionRow` shows a "background" tag on sessions with `background: true`.
**Where**: `src/renderer/src/features/sessions/SessionsList.tsx`
**Depends on**: T5
**Reuses**: tag style of the "principal" chip
**Requirement**: BG-04

**Done when**:

- [x] Walk: the Sessions panel lists the bg session with "background"
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T7: Quick chat path and menu item

**What**: Pure `quickChatPath(project, worktrees)` → path of the main worktree, else `repoPath`; `projectMenu` starts with `newChat` "Novo chat", then "Nova demanda…".
**Where**: `src/shared/projects.ts`, `src/shared/menus.ts`
**Depends on**: T6
**Reuses**: `isMain` worktree flag
**Requirement**: QC-01, QC-02, QC-04

**Done when**:

- [x] `tests/project-pin.test.ts` → quick chat tests for main path (even when it differs from `repoPath`, not first in the list) and fallback with no list; `tests/menus.test.ts` order test updated
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: unit
**Gate**: build

---

### T8: Sidebar quick chat controls

**What**: Project row "+" becomes "Novo chat" (`openTerminal(quickChatPath(...), 'new')`, no dialog); new "Nova demanda" icon button (`GitBranchPlus`) opens the dialog; menu `newChat` runs the same action as the button.
**Where**: `src/renderer/src/features/sidebar/Sidebar.tsx`
**Depends on**: T7
**Reuses**: `openTerminal`, `NewDemandDialog`
**Requirement**: QC-01, QC-03, QC-05

**Done when**:

- [x] Walk: "Novo chat" opens a Claude tab in the principal worktree, no dialog, no new branch; menu "Novo chat" same; "Nova demanda" opens the dialog
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

## Checks

**C1** - "Novo chat" opens in the main worktree's path, also when that path differs from `repoPath` and is not first in the list (QC-01, AC 1)
Proof: `npx vitest run tests/project-pin.test.ts -t "quick chat opens in the main worktree"`

**C2** - With no worktree list loaded, the quick chat path is `repoPath` (QC-02, AC 2)
Proof: `npx vitest run tests/project-pin.test.ts -t "quick chat falls back to the repo path"`

**C3** - The "+" button and the menu "Novo chat" open a Claude tab in the principal worktree with no dialog and no new branch (QC-01, QC-03, AC 1, 3)
Proof: walk - click "Novo chat" on a project: tab "claude" opens in the principal worktree, no dialog, `git branch` unchanged; menu "Novo chat" does the same

**C4** - Project menu order: Novo chat, Nova demanda…, —, Abrir em ▸, Copiar caminho, Cor ▸, —, Fixar no topo, Recolher, —, Remover do IAide… (QC-04, AC 4)
Proof: `npx vitest run tests/menus.test.ts -t "project menu items in order"`

**C5** - The "Nova demanda" icon button opens the "Nova demanda" dialog (QC-05, AC 5)
Proof: walk - click the branch icon on a project row: dialog "Nova demanda em <projeto>" opens

**C6** - The chat title is the first real prompt, then the latest `ai-title` (QC-06, AC 6)
Proof: `npx vitest run tests/indexer.test.ts -t "ignores the opening /clear and follows the latest ai-title"`

**C7** - A transcript with `sessionKind: "bg"` on any line is flagged background; one with only `agent-name` is not (BG-01, AC 1)
Proof: `npx vitest run tests/indexer.test.ts -t "flags background sessions"`

**C8** - The sidebar list leaves out background sessions and sessions with no prompt, with the limit counted after the filter (BG-02, AC 2)
Proof: `npx vitest run tests/indexer.test.ts -t "sidebar list hides background and empty sessions"`

**C9** - An open tab whose chat has no prompt is still listed (BG-03, AC 3)
Proof: `npx vitest run tests/chat-cards.test.ts -t "open tab without transcript is listed"`

**C10** - The default sessions list keeps background sessions with `background: true` (BG-04, AC 4)
Proof: `npx vitest run tests/indexer.test.ts -t "full list keeps background sessions flagged"`

**C11** - The Sessions panel shows "background" on a background session (BG-04, AC 4)
Proof: walk - open the Sessões panel of the worktree holding a bg session: its row shows "background"

**C12** - A tab switches session only on `SessionStart` with `source` clear or resume (BG-05, AC 5)
Proof: `npx vitest run tests/hook-bridge.test.ts -t "rebinds a tab only on clear or resume"`

**C13** - An index of an older version is rebuilt once and the old bg session comes back flagged (BG-06, AC 6)
Proof: `npx vitest run tests/indexer.test.ts -t "version bump flags old background sessions"`

**C14** - Each sidebar chat is a card with a title of up to 2 lines and a status/time line below it (CARD-01, CARD-02, AC 1-2)
Proof: walk - a chat with a long title shows 2 lines ending in "…" and a status/time line under it

**C15** - Waiting reads "Aguardando você" (wait tone), also when running; unread reads "Nova resposta" (run tone) (CARD-03, AC 3)
Proof: `npx vitest run tests/chat-cards.test.ts -t "pending status"`

**C16** - Running reads "Rodando · <tool>", or "Rodando" with no tool (CARD-04, AC 4)
Proof: `npx vitest run tests/chat-cards.test.ts -t "running status"`

**C17** - Open idle (or exited with the tab open) reads "Parado"; a chat with no tab and nothing pending has no status (CARD-05, AC 5)
Proof: `npx vitest run tests/chat-cards.test.ts -t "idle and closed status"`

**C18** - Time reads "nova" for a chat without transcript, else the relative time of the last interaction (CARD-06, AC 6)
Proof: `npx vitest run tests/chat-cards.test.ts -t "card time"`

**C19** - The edge tone follows the state (wait, unread, running, idle) and is none for a closed chat with nothing pending (CARD-07, AC 7)
Proof: `npx vitest run tests/chat-cards.test.ts -t "card edge"`

**C20** - Hover shows "Fixar no topo"/"Desafixar" and "Apagar conversa" on indexed chats; pin, delete, double-click rename and the context menu work (CARD-08, AC 8)
Proof: walk - hover a card: both buttons appear; pin moves it up; double-click renames; right-click opens the chat menu; delete removes it

**C21** - The card of the active tab of the open worktree is marked active; others are not (CARD-09, AC 9)
Proof: `npx vitest run tests/chat-cards.test.ts -t "active card"`

---

## Handoff

**Settled mid-build:** T1 rewinds two migrations in the setup of `tests/projects.test.ts` "migrates an old database" (it assumed the pin was the last migration); its assertions are unchanged.
**Dispatched:** Verifier (validate.md) at `c34d974` - pending
**Walked:** 2026-11-06, built app (`npm run build`) launched with `CLAUDE_CONFIG_DIR=/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/00a581ce-062d-4eb7-8880-39edea60543c/scratchpad/walk2/claude` (fake transcripts), `IAIDE_USER_DATA=/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/00a581ce-062d-4eb7-8880-39edea60543c/scratchpad/walk2/profile` and `IAIDE_DRIVER=/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/00a581ce-062d-4eb7-8880-39edea60543c/scratchpad/walk2/driver.js` (stubs `menu:popup` to log items and answer an id; stubs the delete dialog to log and cancel; live states set through the store; window kept unclosable during the run). Repo `/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/00a581ce-062d-4eb7-8880-39edea60543c/scratchpad/walk2/repos/loja` with 4 chats (one with a 130-char title), a `sessionKind: "bg"` session and a stub with only `ai-title`/`pr-link`. Principal worktree opened: 4 cards, bg and stub absent; long title clamped to 2 lines with "…" (`shots/1-cards.png`). Live C1 running Edit, C2 waiting, C3 Stop unseen → cards "Aguardando você", "Nova resposta", "Rodando · Edit", README with no status (`shots/2-cards-live.png`). Hover README → "Fixar no topo", "Apagar conversa" (`shots/3-hover.png`); pin moved it above the running chat; double-click rename → "README renomeado"; right-click → chat menu; "Apagar conversa" asked "Apagar a conversa “README renomeado”?" (cancelled). Conversas panel: "Objetivo: destravar etiquetas" tagged "background" (`shots/4-sessions-panel.png`). Overview → project row "+" (Novo chat): view = principal worktree, one tab mode new, no dialog, `git branch` still `* main`, card "Nova conversa | Parado | nova" active (`shots/6-quick-chat.png`). Menu: Novo chat, Nova demanda…, —, Abrir em, Copiar caminho, Cor, —, Fixar no topo, Recolher, —, Remover do IAide…; "Novo chat" opened a second tab in the principal worktree, branches unchanged. Branch icon "Nova demanda" → dialog "Nova demanda em loja" (`shots/7-demand-dialog.png`). Log: `/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/00a581ce-062d-4eb7-8880-39edea60543c/scratchpad/walk2/walk.log`.

---

## Phase Execution Map

```
Phase 1:  T1 → T2 → T3 → T4 → T5 → T6 → T7 → T8
```
