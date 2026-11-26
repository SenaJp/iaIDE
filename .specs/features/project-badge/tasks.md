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

- [x] Walk: both Independent Tests pass in the built app, in a dark and a light theme
- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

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

**C15** - A text-presentation symbol (©, ™, ↔, bare ❤) is refused; with U+FE0F it is an emoji (PB-04, AC 5)
Proof: `npx vitest run tests/project-badge.test.ts -t "normalizeEmoji rejects text-presentation symbols without FE0F"`

**C16** - Every plate, even one in the theme panel color, keeps ≥ 1.06:1 between its stops and between edge and middle (PB-04, AC 6)
Proof: `npx vitest run tests/project-badge.test.ts -t "plate keeps a visible step on every color, including the theme panel"`

**C17** - On a colored plate the name and muted text sit within 15° of the project color's hue, for every preset and theme (PB-04, AC 4)
Proof: `npx vitest run tests/project-badge.test.ts -t "plate text keeps the project hue"`

**C18** - The pending counter on the plate uses plate colors: ink ≥ 4.5:1 on its chip, chip ≥ 1.3:1 on the plate, for every preset and theme (PB-04, AC 2)
Proof: `npx vitest run tests/project-badge.test.ts -t "pending counter contrast on every preset and theme"`

**C19** - When main refuses the emoji, the popover gets main's message ("Emoji inválido") and the previous emoji shows again (PB-04, AC 3)
Proof: `npx vitest run tests/project-badge-save.test.ts -t "a refused emoji returns main message and shows the previous one"`

**C20** - Clicked with the pointer over the row, the "Aparência" popover opens just under the slot, whole inside the window and unclipped by the sidebar (PB-04, AC 1)
Proof: walk - mouse real (`sendInputEvent`) sobre "iaIDE": linha em `:hover`, `filter: none`; clique no espaço abriu o popover em `body`, rect 28,259-284,554 numa janela 1480×920, topo = base do espaço + 6, os 4 cantos devolvem o popover em `elementFromPoint`; o mesmo no tema claro (28,344-284,638)

---

## Handoff

**Settled mid-build:** none. Note: T2 updated two schema fixtures (`tests/projects.test.ts` rolls back 3 migrations instead of 2 and now also asserts the `emoji` column; `tests/project-pin.test.ts` builds `Project` with `emoji: null`) - fixtures follow the schema, no assertion loosened.
**Dispatched:** none (5 tasks, one batch: executed inline); Verifier at `HEAD` after `docs(project-badge): record proofs and verifier dispatch` (diff `904b107..HEAD`); no screens sub-agent (the only capture is non-binding)
**Walked:** 2026-11-25, built app (`electron-vite preview` from the worktree, dev-server env such as `ELECTRON_RENDERER_URL` unset so the worktree's own renderer loads) with `IAIDE_USER_DATA=<scratch>/profile` and an `IAIDE_DRIVER` script (`scratchpad/wbadge/driver.js`). Data: three scratch git repos added with `projects:add` - "iaIDE" (red `#e5484d`), "Coinzz" (no color), and a 64-char name (blue). Dark theme "IAide Noite": every project row is a plate (red, blue, neutral) with gradient, edge, top highlight and shadow; no "Cor do projeto" square left in the DOM (C4). Clicking the emoji slot of "iaIDE" opened "Aparência" with the 8 colors and the 32-emoji grid; 🚀 showed before the name, `projects:list` had `emoji: "🚀"` and the popover closed (C7). On "Coinzz": "abc" in "Outro" showed "Use um emoji" and saved nothing; "🇧🇷abc" saved 🇧🇷 (PB-02). Escape closed the popover unchanged (C14). Picking Verde in the popover changed the plate's background at once (C5; the context-menu color items call the same `setProjectColor` but the native menu was not clicked). The 64-char name truncated with "…" and the four buttons stayed inside the plate (C13). Light theme "Gruvbox Claro" after reload: same plates in pale tints, names legible. Walk found and fixed before this commit: the popover was clipped by the sidebar panel (now `fixed`), and the no-emoji placeholder showed without hover. Shots: `scratchpad/wbadge/shots/01..05`. Round 2 (Verifier findings), 2026-11-25, same setup with a fresh profile and `scratchpad/wbadge2/driver.js`, every gesture a real pointer or key event from `win.webContents.sendInputEvent` (mouseMove, mouseDown/mouseUp, keyDown), so `:hover` is real. Dark theme: over "iaIDE" the row matched `:hover` with `filter: none` and `--plate-hover: .06`; clicking the slot opened "Aparência" as a child of `body` at 28,259-284,554 in a 1480×920 window, its top 6 px under the slot, and `elementFromPoint` 4 px inside each corner returned the popover (C20); a click on its "Cor da placa" heading kept it open. Real click on 🚀: shown in the slot, popover closed, `projects:list` had `emoji: "🚀"` (C7). Escape key and a real click at 700,420 each closed it with emoji and color unchanged (C14). C5: real click on Verde in the popover repainted "Coinzz" at once; for the context menu, the driver replaced `Menu.buildFromTemplate` with a stub whose `popup` clicks the template item "Azul" (the native menu cannot be clicked by script), a real right-click on the name opened it through `menu:popup`, the stub picked "Azul", `projects:list` had `#0090ff` and the plate repainted to the blue gradient without reload. PB-04 AC 3: with the `projects:setEmoji` handler replaced by one that throws "Emoji inválido", a real click on 🎨 left the popover open with "Emoji inválido" under the field and the slot back on 🚀. The 64-char name truncated with the buttons inside the plate (C13). Light theme "Gruvbox Claro" after reload: popover under real hover on the long-name row at 28,344-284,638, all four corners hit. Shots: `scratchpad/wbadge2/shots/01-popover-real-hover.png`, `02-after-menu-azul.png`, `03-emoji-invalido.png`, `04-light-popover-real-hover.png`; log `scratchpad/wbadge2/walk.log`.
