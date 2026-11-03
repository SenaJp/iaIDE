# Context Menus Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: inline in `~/.claude/plans/quero-que-tenha-a-eager-rain.md` (Feature 3)
**Status**: Done
**Approved**: 2026-11-03 - user: "User has approved your plan." (plan-mode approval; the plan lists these tasks)
**Mutations**: 3
**Build**: `npm run typecheck`; `npm run build`

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec. Guidelines found: none - strong defaults applied. Samples: `tests/pomodoro.test.ts`, `tests/backgrounds.test.ts`, `vitest.config.mts`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Shared menu builders (`src/shared/*.ts`) | unit | Every menu's items, order, enabled and checked states; 1:1 to spec ACs | `tests/*.test.ts` | `npx vitest run` |
| Main menu template mapping (`src/main/services/*.ts`) | unit | Separators, submenus, checked, enabled, click and dismiss resolution | `tests/*.test.ts` | `npx vitest run` |
| IPC wiring (`src/main/index.ts`, `src/shared/types.ts`) | none | build gate only | - | `npm run typecheck` |
| React components dispatching menu choices (`src/renderer/**`) | none | build gate + walk (repo has no DOM test setup) | - | `npm run typecheck` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | After tasks with unit tests only | `npm test` |
| Full | After tasks with e2e/integration tests | `npm test` |
| Build | After phase completion or no-test tasks | `npm run typecheck && npm test` |

---

## Execution Plan

### Phase 1: Menu engine, builders and surfaces

```
T1 → T2 → T3 → T4 → T5 → T6 → T7
```

---

## Task Breakdown

### T1: Native menu engine with submenus

**What**: `MenuItem` gains `checked` and `submenu`; `popupMenu(items, popup)` builds the Electron template and resolves the chosen id or null; `dialog:confirm` channel; `menu:popup` uses it.
**Where**: `src/main/services/menu.ts`
**Depends on**: None
**Reuses**: current `menu:popup` handler in `src/main/index.ts`
**Requirement**: MENU-02

**Done when**:

- [x] Template mapping and resolution covered by tests
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: unit
**Gate**: build

---

### T2: Menu builders

**What**: Pure builders `terminalMenu`, `projectMenu`, `worktreeMenu`, `terminalTabMenu`, `chatMenu`, `decisionMenu`, `timelineMenu`, and `restartPlan`.
**Where**: `src/shared/menus.ts`
**Depends on**: T1
**Reuses**: items of `ChatList.tsx` and `TerminalArea.tsx` menus
**Requirement**: MENU-01, MENU-02, MENU-03, MENU-04

**Done when**:

- [x] Every menu of the spec built and tested
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T3: Terminal content menu

**What**: Right-click inside xterm opens `terminalMenu` and dispatches copy, paste, select all, clear, interrupt, copy path, Finder, close.
**Where**: `src/renderer/src/features/terminal/TerminalArea.tsx`
**Depends on**: T2
**Reuses**: `getTerm`, `closeTerminals`, `shell:open`, `pty:write`
**Requirement**: MENU-01

**Done when**:

- [x] Walk: copy, paste, interrupt, clear in a shell
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T4: Terminal tab menu

**What**: Tab menu from `terminalTabMenu` with new, restart, clear, session items and the existing close actions.
**Where**: `src/renderer/src/features/terminal/TerminalArea.tsx` (modify)
**Depends on**: T3
**Reuses**: `openTerminal`, `closeTerminals`, `clearScrollback`, `sessions:*`
**Requirement**: MENU-03

**Done when**:

- [x] Walk: restart a shell tab; session items absent on shell
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T5: Sidebar project and worktree menus

**What**: `onContextMenu` on project header and worktree strip using `projectMenu`/`worktreeMenu`; remove-worktree opens the exported `RemoveDialog`; project removal confirms through `dialog:confirm`.
**Where**: `src/renderer/src/features/sidebar/Sidebar.tsx`
**Depends on**: T4
**Reuses**: `ProjectColor` pick, `deleteChats`, `RemoveDialog` from `WorktreeView.tsx`
**Requirement**: MENU-02

**Done when**:

- [x] Walk: color submenu, copy branch, remove worktree dialog
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T6: Conversation menus everywhere

**What**: Shared renderer action runner for `chatMenu`; ChatList switches to it; session rows and "Em andamento" cards get it without rename.
**Where**: `src/renderer/src/features/sessions/sessionMenu.ts`
**Depends on**: T5
**Reuses**: `select`/`pin`/`remove`/`details` logic from `ChatList.tsx`
**Requirement**: MENU-04

**Done when**:

- [x] Walk: right-click a session row and a live card
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T7: Decision and timeline menus

**What**: `onContextMenu` on decisions and timeline rows dispatching copy, open, link, unpin, pin as decision, view subagent.
**Where**: `src/renderer/src/features/sessions/SessionDetail.tsx`
**Depends on**: T6
**Reuses**: `pin` in `TimelineRow`, decision actions in `DecisionsPanel.tsx`
**Requirement**: MENU-04

**Done when**:

- [x] Walk: copy text from an assistant message
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

## Checks

**C1** - Terminal menu lists Copiar, Colar, Selecionar tudo, Limpar, sep, Interromper (Ctrl+C), sep, Copiar caminho, Abrir pasta no Finder, sep, Fechar terminal (MENU-01, AC 1)
Proof: `npx vitest run tests/menus.test.ts -t "terminal menu order"`

**C2** - Copiar is disabled without a selection (MENU-01, AC 2)
Proof: `npx vitest run tests/menus.test.ts -t "copy needs a selection"`

**C3** - Interromper is disabled once the process exited (MENU-01, AC 3)
Proof: `npx vitest run tests/menus.test.ts -t "interrupt needs a live process"`

**C4** - Copiar puts the selection on the clipboard (MENU-01, AC 4)
Proof: walk - shell tab, select text, right-click › Copiar, clipboard holds the selection

**C5** - Colar pastes the clipboard into the terminal (MENU-01, AC 5)
Proof: walk - right-click › Colar, the clipboard text appears at the prompt

**C6** - Interromper sends `\x03` (MENU-01, AC 6)
Proof: walk - run `sleep 30`, right-click › Interromper (Ctrl+C), the prompt returns with `^C`

**C7** - Limpar clears screen and scrollback (MENU-01, AC 7)
Proof: walk - right-click › Limpar, the buffer has no previous lines

**C8** - Project menu lists its items in order with Abrir em and Cor submenus (MENU-02, AC 1)
Proof: `npx vitest run tests/menus.test.ts -t "project menu items"`

**C9** - Cor marks the project's color, or Sem cor when none (MENU-02, AC 2)
Proof: `npx vitest run tests/menus.test.ts -t "project color is checked"`

**C10** - Remover do IAide asks for confirmation before removing (MENU-02, AC 3)
Proof: walk - right-click project › Remover do IAide…, native confirm shows; Cancelar keeps the project

**C11** - Worktree menu lists its items in order (MENU-02, AC 4)
Proof: `npx vitest run tests/menus.test.ts -t "worktree menu items"`

**C12** - Copiar branch disabled on detached HEAD (MENU-02, AC 5)
Proof: `npx vitest run tests/menus.test.ts -t "worktree menu enablement"`

**C13** - Fechar terminais disabled with no terminals (MENU-02, AC 6)
Proof: `npx vitest run tests/menus.test.ts -t "worktree menu enablement"`

**C14** - Remover worktree disabled on the main worktree (MENU-02, AC 7)
Proof: `npx vitest run tests/menus.test.ts -t "worktree menu enablement"`

**C15** - Remover worktree opens the header's remove dialog (MENU-02, AC 8)
Proof: walk - right-click a non-main worktree › Remover worktree…, dialog "Remover worktree" shows

**C16** - Tab menu lists new, restart, clear, session items, then the close actions (MENU-03, AC 1)
Proof: `npx vitest run tests/menus.test.ts -t "tab menu items"`

**C17** - Session items only on Claude tabs with a session (MENU-03, AC 2)
Proof: `npx vitest run tests/menus.test.ts -t "tab session items"`

**C18** - Restart reopens shell as shell, Claude with session as resume, Claude without session as new (MENU-03, AC 3)
Proof: `npx vitest run tests/menus.test.ts -t "restart plan"`

**C19** - Close-others/left/right enablement unchanged (MENU-03, AC 4)
Proof: `npx vitest run tests/menus.test.ts -t "tab close enablement"`

**C20** - Session rows and live cards use the chat menu without Renomear (MENU-04, AC 1)
Proof: `npx vitest run tests/menus.test.ts -t "chat menu without rename"`

**C21** - Sidebar chat menu keeps its previous items (MENU-04, AC 2)
Proof: `npx vitest run tests/menus.test.ts -t "sidebar chat menu"`

**C22** - Decision menu: Abrir conversa when possible, Copiar texto, Abrir link on PR, Desafixar on pinned (MENU-04, AC 3)
Proof: `npx vitest run tests/menus.test.ts -t "decision menu"`

**C23** - Assistant message menu: Copiar texto, Fixar como decisão (MENU-04, AC 4)
Proof: `npx vitest run tests/menus.test.ts -t "timeline assistant menu"`

**C24** - Other timeline items: Copiar texto, plus Ver subagent on tools with a subagent (MENU-04, AC 5)
Proof: `npx vitest run tests/menus.test.ts -t "timeline other menu"`

**C25** - Copiar texto copies the item's full text (MENU-04, AC 6)
Proof: `npx vitest run tests/timeline-text.test.ts -t "copy text gets the full text"`

**C28** - Conversation actions target the deepest worktree containing the chat (edge case)
Proof: `npx vitest run tests/menus.test.ts -t "deepest worktree"`

**C26** - Dismissing the menu resolves to no choice (edge case)
Proof: `npx vitest run tests/menu-template.test.ts -t "dismiss resolves null"`

**C27** - Picking a submenu item resolves its id (edge case)
Proof: `npx vitest run tests/menu-template.test.ts -t "submenu click resolves its id"`

---

## Handoff

**Settled mid-build:** none
**Dispatched:** Verifier at `4922ec8` (feature commits `0720dbd..4922ec8`) - returned FAIL, 4 findings
**Walked:** 2026-11-03, built app with `IAIDE_USER_DATA=<scratch profile>` and an `IAIDE_DRIVER` that replaces the main `menu:popup` handler (records the items the renderer sends, returns a chosen id) and `dialog:confirm` (returns Cancelar); contextmenu events dispatched on the real elements. Projects: this repo (read-only use) and a scratch git repo with a `feature-x` worktree. P1 terminal: empty spot → "Copiar" off; Selecionar tudo → "Copiar" on; Copiar → clipboard starts with the shell's first line; Colar with "echo pasted-ok" → prompt shows it; `sleep 30` + Interromper → `^C` and a new prompt; Limpar → 7 rows to 1; Copiar caminho → repo path. P1 sidebar: project menu with Abrir em▸[Finder, VS Code, Cursor] and Cor▸ with "Sem cor(✓)"; picking Azul sets `#0090ff` and the next menu shows "Azul(✓)"; Remover do IAide… → confirm shown once, cancel keeps 2 projects; main worktree → "Remover worktree…(off)", Copiar branch → "main"; scratch main worktree without terminals → "Fechar terminais(off)"; `feature-x` › Remover worktree… → dialog "Remover worktree" shown. P2 tab: shell tab menu without session items, Reiniciar replaces the pty with a new shell. P2 lists: inspector session row → chat menu without "Renomear…"; assistant message › Copiar texto → clipboard holds the message; Agent tool row → "Copiar texto, Ver subagent"; decision → "Abrir conversa, Copiar texto". Walk found clipboard writes/reads failing without window focus (navigator.clipboard) - fixed in `fix(menus): use the main-process clipboard`.
