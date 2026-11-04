# Env Editor Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: inline in `~/.claude/plans/quero-que-por-dentro-rustling-bee.md`
**Status**: Done
**Approved**: 2026-11-04 - user: "ja pode criar spec e commitar tudo. lembre-se de sempre criar as specs para documentarmos melhor o projeto" (the code was built from the approved plan before this file existed; this file records it task by task)
**Mutations**: 3
**Build**: `npm run typecheck`; `npm run build`

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec. Guidelines found: `.specs/LESSONS.md` (L-001: display rules in pure shared functions). Samples: `tests/backgrounds.test.ts`, `tests/backgrounds-service.test.ts`, `tests/pomodoro.test.ts`, `vitest.config.mts`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Shared domain logic (`src/shared/*.ts`) | unit | All branches; 1:1 to spec ACs; every listed edge case | `tests/*.test.ts` | `npx vitest run` |
| Main services with injected deps (`src/main/services/*.ts`) | unit | Every AC the service owns, against real temp dirs | `tests/*-service.test.ts` | `npx vitest run` |
| IPC wiring (`src/main/index.ts`, `src/shared/types.ts`) | none | build gate only | - | `npm run typecheck` |
| React components (`src/renderer/**`) | none | build gate + walk (repo has no DOM test setup) | - | `npm run typecheck` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | After tasks with unit tests only | `npm test` |
| Full | After tasks with e2e/integration tests | `npm test` |
| Build | After phase completion or no-test tasks | `npm run typecheck && npm test` |

---

## Execution Plan

### Phase 1: Domain, service, wiring and UI

```
T1 → T2 → T3 → T4 → T5
```

---

## Task Breakdown

### T1: .env format rules

**What**: Pure parser/serializer that keeps untouched lines byte for byte, edit helpers, name rules, masking and reveal-index helpers.
**Where**: `src/shared/env.ts`
**Depends on**: None
**Reuses**: none
**Requirement**: ENV-01, ENV-02, ENV-03

**Done when**:

- [x] `parseEnv`/`serializeEnv`/`setVar`/`addVar`/`removeLine`/`envProblem`/`duplicateKeys`/`maskedLabel`/`insertedIndex`/`revealedAfterRemove` follow the spec ACs
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(env): add .env parser and display rules`

---

### T2: Env files service

**What**: `EnvFiles` lists, reads, writes (atomic, mtime-checked, symlink-aware), creates and copies from main, only at known worktree roots.
**Where**: `src/main/services/envFiles.ts`
**Depends on**: T1
**Reuses**: injected-deps pattern of `src/main/services/backgrounds.ts`
**Requirement**: ENV-01, ENV-03, ENV-05, ENV-06, ENV-07

**Done when**:

- [x] Every service AC has a temp-dir test
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(env): add env files service`

---

### T3: Env IPC channels

**What**: `env:list`, `env:read`, `env:write`, `env:copyable`, `env:copyFromMain` in the contract and main handlers, with roots checked through `WorktreeService.locate` and tracking through `git ls-files`.
**Where**: `src/main/index.ts`
**Depends on**: T2
**Reuses**: `IpcApi` in `src/shared/types.ts`, `WorktreeService.locate`/`roots`, `git()`
**Requirement**: ENV-01, ENV-06, ENV-07

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

**Commit**: `feat(env): expose env files over ipc`

---

### T4: Env panel

**What**: Inspector panel with file tabs, Tabela/Texto toggle, masked rows with reveal, add/remove, save/discard, create dialog, copy-from-main offer and git warning.
**Where**: `src/renderer/src/features/env/EnvPanel.tsx`
**Depends on**: T3
**Reuses**: `Button`, `IconButton`, `Empty`, `ErrorNote`, `Dialog`, `Field`, `inputClass` from `components/ui.tsx`; `call`/`useQuery`/`errorText` from `lib/api.ts`
**Requirement**: ENV-01, ENV-02, ENV-03, ENV-04, ENV-05, ENV-06, ENV-07

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

**Commit**: `feat(env): add env editor panel`

---

### T5: Header button and inspector tab

**What**: Key icon "Variáveis de ambiente" in the worktree header opening the inspector on the new "Variáveis" tab; the panel stays mounted once opened.
**Where**: `src/renderer/src/features/worktree/WorktreeView.tsx`
**Depends on**: T4
**Reuses**: `setInspectorTab` + `savePrefs` pattern of `src/renderer/src/features/sessions/sessionMenu.ts`
**Requirement**: ENV-01, ENV-03

**Done when**:

- [x] `InspectorTab` includes `'env'`
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

**Commit**: `feat(env): open the env editor from the worktree header`

---

## Checks

**C1** - Clicking the header key icon shows the inspector with "Variáveis" selected, opening it when hidden (ENV-01, AC 1)
Proof: walk - inspector hidden, click "Variáveis de ambiente": panel opens, selected tab reads "Variáveis"

**C2** - Only `.env`/`.env.<segmento>` files at the root are listed, `.env` first then alphabetical (ENV-01, AC 2)
Proof: `npx vitest run tests/env-service.test.ts tests/env.test.ts -t "lists only env files|accepts .env and .env.<name> only|sorts .env first"`

**C3** - A folder that is not a known worktree root is refused with "Pasta fora dos worktrees conhecidos" (ENV-01, AC 3)
Proof: `npx vitest run tests/env-service.test.ts -t "refuses unknown roots"`

**C4** - A bad file name is refused with "Nome de arquivo inválido: use .env ou .env.<nome>" (ENV-01, AC 4)
Proof: `npx vitest run tests/env-service.test.ts -t "refuses bad names"`

**C5** - A worktree without `.env*` shows "Nenhum .env neste worktree" and "Criar arquivo" (ENV-01, AC 5)
Proof: walk - worktree with no `.env*` files: empty state text and "Criar arquivo" button

**C6** - A hidden value shows `••••••••` whatever its length, "vazio" when empty (ENV-02, AC 1)
Proof: `npx vitest run tests/env.test.ts -t "masked label hides length"`

**C7** - The eye reveals one row's value in an editable field and hides it again (ENV-02, AC 2)
Proof: walk - click the eye of the first row: input with the real value; click again: dots

**C8** - "Mostrar todos" reveals every row and "Ocultar todos" hides them (ENV-02, AC 3)
Proof: walk - click "Mostrar todos": no masked row left, label "Ocultar todos"; click it: every row masked

**C9** - An added variable starts revealed (ENV-02, AC 4)
Proof: `npx vitest run tests/env.test.ts -t "new row starts revealed"`

**C10** - Removing a row keeps the other rows' revealed state (ENV-02, AC 5)
Proof: `npx vitest run tests/env.test.ts -t "reveal follows removal"`

**C11** - Values read like dotenv: export, single/double quotes, inline comments, multi-line (ENV-03, AC 1)
Proof: `npx vitest run tests/env.test.ts -t "reads values like dotenv"`

**C12** - An untouched file is written back byte for byte, LF and CRLF (ENV-03, AC 2)
Proof: `npx vitest run tests/env.test.ts -t "untouched file round-trips byte for byte|text mode keeps line endings"`

**C13** - Editing one variable rewrites only its line, keeping `export` and the inline comment (ENV-03, AC 3)
Proof: `npx vitest run tests/env.test.ts -t "edits only the changed line"`

**C14** - Values with space, `#`, quotes, backslash or newline are quoted and read back unchanged (ENV-03, AC 4)
Proof: `npx vitest run tests/env.test.ts -t "quotes unsafe values so they read back unchanged"`

**C15** - An added variable goes last, before the final newline (ENV-03, AC 5)
Proof: `npx vitest run tests/env.test.ts -t "adds before the trailing newline"`

**C16** - A name outside `^[A-Za-z_][A-Za-z0-9_.]*$` blocks saving with `Nome inválido: "<nome>"` (ENV-03, AC 6)
Proof: `npx vitest run tests/env.test.ts -t "invalid name blocks save"`

**C17** - A repeated name is flagged but saving stays allowed (ENV-03, AC 7)
Proof: `npx vitest run tests/env.test.ts -t "duplicates warn only"`

**C18** - A file changed on disk after reading is not overwritten, with "<nome> foi alterado fora do app. Recarregue antes de salvar." (ENV-03, AC 8)
Proof: `npx vitest run tests/env-service.test.ts -t "refuses to save over outside edits"`

**C19** - Saving keeps the file mode and leaves no temp file (ENV-03, AC 9)
Proof: `npx vitest run tests/env-service.test.ts -t "save keeps mode and leaves no temp file"`

**C20** - A symlinked file is written through, keeping the link (ENV-03, AC 10)
Proof: `npx vitest run tests/env-service.test.ts -t "writes through a symlink"`

**C21** - Content over 256 KB is refused with "O arquivo passa de 256 KB" (ENV-03, AC 11)
Proof: `npx vitest run tests/env-service.test.ts -t "rejects files over 256 KB"`

**C22** - An unclosed quote keeps the line as-is and not as a variable (ENV-03, AC 12)
Proof: `npx vitest run tests/env.test.ts -t "unclosed quote stays untouched"`

**C23** - Switching file with unsaved changes asks "Descartar alterações?" first (ENV-03, AC 13)
Proof: walk - edit a value, click another file tab: native confirm "Descartar alterações?"; Cancelar keeps the edit

**C24** - Unsaved edits survive switching inspector tabs (ENV-03, AC 14)
Proof: walk - edit a value, open "Conversas", back to "Variáveis": edit still there, "Salvar" enabled

**C25** - "Texto" shows the whole file, comments and values included, editable (ENV-04, AC 1)
Proof: walk - click "Texto": textarea holds `# Banco` and the real values

**C26** - Back to "Tabela", the table shows what was typed in the text (ENV-04, AC 2)
Proof: walk - in Texto append `FROM_TEXT=1`, click "Tabela": row `FROM_TEXT` present

**C27** - Creating a file makes it empty, mode 600 (ENV-05, AC 1)
Proof: `npx vitest run tests/env-service.test.ts -t "creates with mode 600"`

**C28** - Creating over an existing file is refused with "<nome> já existe" and the file is unchanged (ENV-05, AC 2)
Proof: `npx vitest run tests/env-service.test.ts -t "create never overwrites"`

**C29** - A non-main worktree is offered each `.env*` main has and it lacks (ENV-06, AC 1)
Proof: `npx vitest run tests/env-service.test.ts -t "offers what main has and the worktree lacks"`

**C30** - Copy from main creates the file with the same content (ENV-06, AC 2)
Proof: `npx vitest run tests/env-service.test.ts -t "copies the same content"`

**C31** - Copy over an existing worktree file is refused and its content kept (ENV-06, AC 3)
Proof: `npx vitest run tests/env-service.test.ts -t "copy never overwrites"`

**C32** - The main worktree gets no copy offer (ENV-06, AC 4)
Proof: `npx vitest run tests/env-service.test.ts -t "main worktree gets no copy offer"`

**C33** - A git-tracked file shows "<nome> é versionado no git: …" (ENV-07, AC 1)
Proof: walk - open the committed `.env.example`: the warning text is on screen; `.env` (ignored) shows none

**C35** - In the panel, "Adicionar variável" shows the new row revealed and leaves the others as they were (ENV-02, AC 4)
Proof: walk - "Adicionar variável": the new row shows an editable value field, the others stay masked

**C36** - In the panel, removing a row keeps the other rows' revealed state (ENV-02, AC 5)
Proof: walk - reveal row 3, remove row 1: the row formerly 3 is still revealed, the rest masked

**C34** - An unreadable folder lists nothing and a failing git lists files as untracked (Edge cases)
Proof: `npx vitest run tests/env-service.test.ts -t "unreadable folder or failing git degrade"`

---

## Handoff

**Settled mid-build:** user: "ja pode criar spec e commitar tudo. lembre-se de sempre criar as specs para documentarmos melhor o projeto"
**Dispatched:** Verifier at `7d0c348` (feature commits `713337c..7d0c348`) - returned FAIL, 8 findings, closed in `057be3d`
**Walked:** 2026-11-04, built app with `IAIDE_USER_DATA=<scratch profile>` and an `IAIDE_DRIVER` that replaces `dialog:confirm` (records the message, answers Cancelar); clicks dispatched on the real elements. Projects: scratch repo `repo` (`.env` gitignored with a `# Banco` comment, `.env.example` committed) plus an isolated worktree, and scratch repo `repo2` with no `.env*`. C1: inspector hidden, key icon → tabs "Variáveis" and `.env` selected. Masked: 3 rows of dots. C7: eye on row 1 → input `postgres://u:secret@localhost/db`, 2 masked; eye again → 3 masked. C8: "Mostrar todos" → 0 masked, label "Ocultar todos"; click → 3 masked. Save: edit DATABASE_URL + add `NEW_VAR=hello world` → disk keeps `# Banco` and `export API_KEY="abc def" # chave`, ends with `NEW_VAR='hello world'`, Salvar disabled after. C24: edit, Conversas, back → value `EDITED`, Salvar enabled. C23: `.env.example` tab with the edit → confirm "Descartar alterações?", Cancelar → still `.env` with `EDITED`. C25: Texto → textarea has `# Banco` and the real URL. C26: append `FROM_TEXT=1`, Tabela → keys DATABASE_URL, API_KEY, PORT, FROM_TEXT. C33: `.env.example` shows ".env.example é versionado no git"; `.env` shows none. Isolated worktree: tab `.env.example` only, "Copiar .env do principal" → same content as main. C5: `repo2` → "Nenhum .env neste worktree" + "Criar arquivo" → dialog "Novo arquivo de ambiente" → Criar → tab `.env`, empty file, mode 600. IPC: `env:read('/etc','passwd')` → "Pasta fora dos worktrees conhecidos"; `'../x'` → "Nome de arquivo inválido". Walk found: key input took the full row width pushing value and buttons off the panel, and the copy offer only showed when no `.env*` existed - both fixed before the T4 commit. Round 2 (after `057be3d`), scratch repo `repo3` with a CRLF `.env` (A, `# c`, B, C, D): opened clean (Salvar disabled). C10: reveal C, remove A → B masked, C shown, D masked. C9: Adicionar variável → new row shown, others unchanged. Texto untouched → Salvar disabled; change `B=2` to `B=22` and save → disk `A=1\r\n# c\r\nB=22\r\nC=3\r\nD=4\r\n`.

---
