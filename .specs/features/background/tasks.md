# Background Image Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: inline in `~/.claude/plans/quero-que-tenha-a-eager-rain.md` (Feature 2)
**Status**: Done
**Approved**: 2026-11-03 - user: "User has approved your plan." (plan-mode approval; the plan lists these tasks)
**Mutations**: 3
**Build**: `npm run typecheck`; `npm run build`

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec. Guidelines found: none - strong defaults applied. Samples: `tests/pomodoro.test.ts`, `tests/pomodoro-service.test.ts`, `vitest.config.mts`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Shared domain logic (`src/shared/*.ts`) | unit | All branches; 1:1 to spec ACs; every listed edge case | `tests/*.test.ts` | `npx vitest run` |
| Main services with injected deps (`src/main/services/*.ts`) | unit | Every AC the service owns; real temp dirs for fs; injected fetch | `tests/*.test.ts` | `npx vitest run` |
| IPC / protocol wiring (`src/main/index.ts`, `src/shared/types.ts`, `index.html`) | none | build gate only | - | `npm run typecheck` |
| React components and DOM glue (`src/renderer/**`) | none | build gate + walk (repo has no DOM test setup) | - | `npm run typecheck` |
| Binary assets (`resources/backgrounds/`) | none | build gate only | - | `npm run typecheck` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | After tasks with unit tests only | `npm test` |
| Full | After tasks with e2e/integration tests | `npm test` |
| Build | After phase completion or no-test tasks | `npm run typecheck && npm test` |

---

## Execution Plan

### Phase 1: Model, assets, main, UI

```
T1 → T2 → T3 → T4 → T5 → T6 → T7
```

---

## Task Breakdown

### T1: Background preference model

**What**: `BackgroundPref`, defaults, clamp, preset catalog, `backgroundUrl`, `sanitizeBackground`; `background` field in `Preferences` with deep merge.
**Where**: `src/shared/backgrounds.ts`
**Depends on**: None
**Reuses**: `withDefaults` merge pattern, `clampSettings` style from `src/shared/pomodoro.ts`
**Requirement**: BG-01, BG-03

**Done when**:

- [x] Catalog, clamp and sanitize follow spec ACs
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T2: Background style tokens

**What**: `backgroundStyle(pref, theme)` returning image URL, dim, blur, translucent ground/panel/term tokens and xterm background.
**Where**: `src/shared/backgrounds.ts` (modify)
**Depends on**: T1
**Reuses**: `Theme` from `src/shared/themes.ts`
**Requirement**: BG-01, BG-03

**Done when**:

- [x] Tokens are solid with no background and `color-mix` at `panelOpacity` with one
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T3: Preset images

**What**: 8 Unsplash photos at 2560 px plus 480×300 thumbnails in `resources/backgrounds/`, matching the catalog ids.
**Where**: `resources/backgrounds/`
**Depends on**: T2
**Reuses**: none
**Requirement**: BG-01

**Done when**:

- [x] Every catalog id has `<id>.jpg` and `<id>-thumb.jpg`
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T4: Background file service

**What**: `resolveBackgroundPath`, `downloadImage` (injected fetch, 15 s, 15 MB, content-type) and `UserBackgrounds` (import file / save bytes, delete previous).
**Where**: `src/main/services/backgrounds.ts`
**Depends on**: T3
**Reuses**: none
**Requirement**: BG-02

**Done when**:

- [x] Every error message of BG-02 is produced by its condition
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T5: Protocol and IPC wiring

**What**: `iaide-bg` privileged scheme + `protocol.handle`, `background:pickFile`, `background:fromUrl`, `preferences:get` sanitizing the background, CSP `img-src` + `iaide-bg:`.
**Where**: `src/main/index.ts`
**Depends on**: T4
**Reuses**: handlers map, `dialog`, `net.fetch`
**Requirement**: BG-01, BG-02

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T6: Apply background in the window

**What**: `applyBackground` sets CSS vars from `backgroundStyle`, mirrors to localStorage for boot; fixed image layer in `App.tsx`; xterm `allowTransparency` and theme background.
**Where**: `src/renderer/src/lib/background.ts`
**Depends on**: T5
**Reuses**: `applyTheme`/`applyStoredTheme` pattern in `lib/theme.ts`, `setTerminalTheme`
**Requirement**: BG-01, BG-03

**Done when**:

- [x] Walk: preset visible behind sidebar and terminal; reopen keeps it with no flash
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T7: Background preferences section

**What**: "Fundo" section: preset gallery with credit, "Escolher arquivo…", link field with error, three sliders, "Remover fundo".
**Where**: `src/renderer/src/features/settings/PreferencesView.tsx`
**Depends on**: T6
**Reuses**: `Section`, `savePrefs`, range input pattern from Terminal section
**Requirement**: BG-01, BG-02, BG-03

**Done when**:

- [x] Walk: preset, file, https link, http link error, sliders, remove
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

## Checks

**C1** - Catalog has 8 presets, each with title, credit "Unsplash" and a CDN link (BG-01, AC 1)
Proof: `npx vitest run tests/backgrounds.test.ts -t "catalog has 8 presets"`

**C2** - A chosen preset maps to `iaide-bg://preset/<id>.jpg` and survives the preferences merge (BG-01, AC 2)
Proof: `npx vitest run tests/backgrounds.test.ts -t "preset url and merge"`

**C3** - With a background, ground/panel/term tokens are the theme color at panelOpacity % (BG-01, AC 3)
Proof: `npx vitest run tests/backgrounds.test.ts -t "translucent tokens"`

**C4** - Reopening applies the saved background before preferences arrive (BG-01, AC 4)
Proof: walk - relaunch with a preset saved: first screenshot after load already shows the photo

**C5** - Picked file of an accepted type up to 15 MB is copied into the user folder (BG-02, AC 1)
Proof: `npx vitest run tests/backgrounds-service.test.ts -t "imports a picked file"`

**C6** - https link is downloaded and saved into the user folder (BG-02, AC 2)
Proof: `npx vitest run tests/backgrounds-service.test.ts -t "downloads an https image"`

**C7** - Non-https link fails with "Use um link https://" (BG-02, AC 3)
Proof: `npx vitest run tests/backgrounds-service.test.ts -t "rejects non-https"`

**C8** - HTTP error status fails with "Não foi possível baixar a imagem (HTTP <status>)" (BG-02, AC 4)
Proof: `npx vitest run tests/backgrounds-service.test.ts -t "http error status"`

**C9** - Wrong content-type fails with "O link não aponta para uma imagem png, jpg, webp ou gif" (BG-02, AC 5)
Proof: `npx vitest run tests/backgrounds-service.test.ts -t "wrong content-type"`

**C10** - Over 15 MB (file or link) fails with "A imagem passa de 15 MB" (BG-02, AC 6)
Proof: `npx vitest run tests/backgrounds-service.test.ts -t "over 15 MB"`

**C11** - Download over 15 s fails with "O download demorou mais de 15 s" (BG-02, AC 7)
Proof: `npx vitest run tests/backgrounds-service.test.ts -t "timeout"`

**C12** - Saving a new user image deletes the previous ones (BG-02, AC 8)
Proof: `npx vitest run tests/backgrounds-service.test.ts -t "deletes previous user images"`

**C13** - Dim maps to a black overlay at the chosen 0–80 % (BG-03, AC 1)
Proof: `npx vitest run tests/backgrounds.test.ts -t "dim and blur"`

**C14** - Blur maps to the chosen 0–20 px radius (BG-03, AC 2)
Proof: `npx vitest run tests/backgrounds.test.ts -t "dim and blur"`

**C15** - Panel opacity applies to ground, panel and term (BG-03, AC 3)
Proof: `npx vitest run tests/backgrounds.test.ts -t "translucent tokens"`

**C16** - Out-of-range values clamp to dim 0–80, blur 0–20, opacity 40–100, rounded (BG-03, AC 4)
Proof: `npx vitest run tests/backgrounds.test.ts -t "clamps"`

**C17** - Remove → solid theme tokens and opaque terminal background (BG-03, AC 5)
Proof: `npx vitest run tests/backgrounds.test.ts -t "no background keeps solid theme"`

**C18** - Missing user file or unknown preset id → no background (edge cases)
Proof: `npx vitest run tests/backgrounds.test.ts -t "sanitize"`

**C21** - A redirect away from https fails with "Use um link https://" (edge cases)
Proof: `npx vitest run tests/backgrounds-service.test.ts -t "rejects non-https redirects"`

**C20** - With a background, the terminal viewport is transparent so the image shows through the term surface (BG-01, AC 2)
Proof: walk - worktree view › Abrir shell with a preset active: `.xterm-viewport` computes `rgba(0, 0, 0, 0)` and the photo shows behind the prompt

**C19** - Protocol refuses traversal, separators, bad extensions and unknown hosts (edge cases)
Proof: `npx vitest run tests/backgrounds-service.test.ts -t "resolveBackgroundPath"`

---

## Handoff

**Settled mid-build:** none
**Dispatched:** Verifier at `c07ed09` (diff `df53fe3..c07ed09`, feature commits from `62c3f2b`) - returned FAIL, 4 findings
**Walked:** 2026-11-03, built app with `IAIDE_USER_DATA=<scratch profile>` and an `IAIDE_DRIVER` script. P1 preset: Preferências › Fundo › "Via Láctea" → `<html data-bg="on">`, `--bg-image: url("iaide-bg://preset/via-lactea.jpg")`, ground `color-mix(in srgb, #141a21 80%, transparent)`; photo visible behind sidebar and page. Relaunch with "Nebulosa" saved → at `did-finish-load`, before preferences arrive, `data-bg="on"` and the nebulosa URL are already set. P1 own image: link `http://example.com/a.jpg` → "Use um link https://"; `https://example.com/` → "O link não aponta para uma imagem png, jpg, webp ou gif"; an Unsplash https JPEG → tile "Sua imagem" appears and the window shows `iaide-bg://user/bg-….jpg`. "Escolher arquivo…" opens the native dialog, which the driver cannot drive (covered by `imports a picked file`). P1 ajustes: Escurecer 80 → `--bg-dim: 0.8`; Desfoque 12 → `--bg-blur: 12px`; Opacidade 40 → tokens at 40%. Terminal: project added through IPC, worktree view › "Abrir shell" → viewport was opaque black (xterm.css `#000`); fixed in `fix(background): let the image show through the terminal`, rerun shows `rgba(0, 0, 0, 0)` and the photo behind the prompt. "Remover fundo" → no `data-bg`, ground `#141a21`.
