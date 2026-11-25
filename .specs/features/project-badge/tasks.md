# Project Badge Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: inline below
**Status**: Approved
**Approved**: 2026-11-25 - user: "Sim"
**Mutations**: 3
**Build**: `npm run typecheck`; `npm run build`

Design notes:
- `src/shared/projectBadge.ts` (pure, no DOM): `plateColors(color: string | null, ui: Theme['ui'], kind)` → `{ top, bottom, edge, highlight, shadow, text, textMuted }` hex/rgba computed by sRGB mixing of the project color with the theme's `panel`/`ink`; the neutral plate mixes `raised`/`line`. `contrast(a, b)` (WCAG ratio). `EMOJI_GRID` (32). `normalizeEmoji(text)` → first grapheme if it is an emoji (`\p{Extended_Pictographic}`, regional-indicator pair or keycap), else null.
- `projects.emoji TEXT` column (migration), `ProjectService.setEmoji` validates with `normalizeEmoji` and throws "Emoji inválido".
- `ProjectAppearance` popover replaces `ProjectColor`; the plate is styled from `plateColors` with the current theme's `ui`.

---

## Test Coverage Matrix

> Guidelines found: none - strong defaults applied. Samples: `tests/projects.test.ts`, `tests/worktrees.test.ts`, `tests/menus.test.ts`. Lesson L-001 applied: colors, contrast and emoji rules live in `src/shared/projectBadge.ts`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Shared rules (`src/shared/projectBadge.ts`) | unit | Every AC; contrast over every preset color × every theme | `tests/project-badge.test.ts` | `npx vitest run` |
| Project service (`src/main/services/git.ts` `ProjectService`) | unit (in-memory SQLite) | Save, clear, reject, persists across a reopened DB | `tests/project-badge-service.test.ts` | `npx vitest run` |
| IPC contract, wiring, React | none | build gate + walk | - | `npm run typecheck` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | After tasks with unit tests only | `npm test` |
| Full | After tasks with e2e/integration tests | `npm test` |
| Build | After phase completion or no-test tasks | `npm run typecheck && npm test && npm run build` |

---

## Execution Plan

### Phase 1: Rules, storage, screens

```
T1 → T2 → T3 → T4 → T5
```

---

## Task Breakdown

### T1: Badge rules

**What**: `plateColors`, `contrast`, `EMOJI_GRID`, `normalizeEmoji`.
**Where**: `src/shared/projectBadge.ts`
**Depends on**: None
**Reuses**: `PROJECT_COLORS` (`src/shared/menus.ts`), `THEMES` (`src/shared/themes.ts`)
**Requirement**: PB-01, PB-02

**Done when**:

- [x] `tests/project-badge.test.ts` covers every check below owned by T1
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T2: Emoji storage

**What**: Migration `ALTER TABLE projects ADD COLUMN emoji TEXT`; `Project.emoji`; `ProjectService.list` maps it; `setEmoji(id, emoji | null)` normalizes or throws "Emoji inválido".
**Where**: `src/main/services/git.ts` (modify)
**Depends on**: T1
**Reuses**: `setColor` pattern, migrations list in `src/main/db/index.ts`
**Requirement**: PB-02

**Done when**:

- [x] `tests/project-badge-service.test.ts` passes
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T3: IPC channel

**What**: `projects:setEmoji` in `IpcApi` and its handler.
**Where**: `src/main/index.ts` (modify)
**Depends on**: T2
**Reuses**: `projects:setColor`
**Requirement**: PB-02

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: none
**Gate**: build

---

### T4: Appearance popover

**What**: `ProjectAppearance`: emoji slot button, popover with colors, custom color, "Sem cor", 32-emoji grid, "Outro" field with "Use um emoji", "Sem emoji"; Escape/click-outside close.
**Where**: `src/renderer/src/features/sidebar/ProjectAppearance.tsx`
**Depends on**: T3
**Reuses**: `ProjectColor` popover code, `setProjectColor`
**Requirement**: PB-02, PB-03

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: none
**Gate**: build

---

### T5: Plate on the project row

**What**: `ProjectGroup` row drawn as the plate from `plateColors` with the current theme; `ProjectColor` removed; long names truncate inside the plate.
**Where**: `src/renderer/src/features/sidebar/Sidebar.tsx` (modify)
**Depends on**: T4
**Reuses**: `themeById`, store `prefs.theme`
**Requirement**: PB-01, PB-03

**Done when**:

- [ ] Walk: both Independent Tests pass in the built app, in a dark and a light theme
- [ ] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: none
**Gate**: build

---

## Checks

**C1** - A colored plate is a vertical gradient of that color (top lighter than bottom), with edge, highlight and shadow (PB-01, AC 1)
Proof: `npx vitest run tests/project-badge.test.ts -t "colored plate is a lighter-on-top gradient of the color"`

**C2** - No color → a neutral plate from the theme's surfaces (PB-01, AC 2)
Proof: `npx vitest run tests/project-badge.test.ts -t "neutral plate without color"`

**C3** - Text over the plate has contrast ≥ 4.5:1 against the plate's middle, for every preset color and theme (PB-01, AC 3)
Proof: `npx vitest run tests/project-badge.test.ts -t "text contrast on every preset and theme"`

**C4** - The color square left of the name is gone (PB-01, AC 4)
Proof: walk - nenhuma linha de projeto mostra o quadradinho; o lado esquerdo é o emoji ou vazio

**C5** - Changing the color repaints the plate at once (PB-01, AC 5)
Proof: walk - escolher Vermelho pelo popover e Azul pelo menu de contexto: a placa muda sem recarregar

**C6** - Clicking the emoji slot opens "Aparência" with colors and a 32-emoji grid (PB-02, AC 1)
Proof: `npx vitest run tests/project-badge.test.ts -t "emoji grid has 32 distinct emojis"`

**C7** - Picking a grid emoji shows it left of the name, saves it and closes the popover (PB-02, AC 2)
Proof: walk - clicar 🚀 na grade: aparece antes do nome, popover fecha, `projects:list` traz `emoji: "🚀"`

**C8** - The "Outro" field keeps only the first grapheme when it is an emoji (PB-02, AC 3)
Proof: `npx vitest run tests/project-badge.test.ts -t "normalizeEmoji keeps the first emoji grapheme"`

**C9** - Text not starting with an emoji is refused ("Use um emoji") (PB-02, AC 4)
Proof: `npx vitest run tests/project-badge.test.ts -t "normalizeEmoji refuses text"`

**C10** - "Sem emoji" clears it (PB-02, AC 5)
Proof: `npx vitest run tests/project-badge-service.test.ts -t "clears the emoji"`

**C11** - The emoji survives a restart (PB-02, AC 6)
Proof: `npx vitest run tests/project-badge-service.test.ts -t "emoji persists in the database"`

**C12** - Main refuses a non-emoji with "Emoji inválido" and keeps the previous one (PB-02, AC 7)
Proof: `npx vitest run tests/project-badge-service.test.ts -t "refuses a non-emoji and keeps the previous"`

**C13** - Long names truncate inside the plate; buttons stay inside (PB-03)
Proof: walk - projeto com nome de 60 caracteres: reticências, botões visíveis dentro da placa

**C14** - Escape or click outside closes the popover unchanged (PB-03)
Proof: walk - abrir "Aparência", Escape: fecha sem mudar; abrir, clicar fora: fecha sem mudar

---

## Handoff

**Settled mid-build:** none. Note: T2 updated two schema fixtures (`tests/projects.test.ts` rolls back 3 migrations instead of 2 and now also asserts the `emoji` column; `tests/project-pin.test.ts` builds `Project` with `emoji: null`) - fixtures follow the schema, no assertion loosened.
**Dispatched:** none (5 tasks, one batch: executed inline)
**Walked:** pending
