# Links and Input Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: inline - link and key rules as pure functions (`src/shared/links.ts`, `src/renderer/src/features/terminal/optionKey.ts`, `withUtf8Locale` in `src/main/services/pty.ts`), wired into xterm options, the main window and the Markdown renderers
**Status**: In Progress
**Approved**: 2026-11-25 - user: "Preciso que isso seja ajustado... Ajuste isso também. Faça aí um worktree separado para não ficar fechando e abrindo minha aplicação."
**Mutations**: 3
**Build**: `npm run typecheck`; `npm run build`

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec. Guidelines found: none - strong defaults applied. Samples: `tests/worktrees.test.ts`, `tests/menus.test.ts`, `tests/chat-cards.test.ts`, `vitest.config.mts` (node environment, no DOM). Confirmed lesson L-001 applied: every rule lives in a pure function with a unit test.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Shared rules (`src/shared/*.ts`) | unit | 1:1 to LNK-01, LNK-04 and every edge case, both sides of each rule | `tests/*.test.ts` | `npx vitest run` |
| Renderer pure key rule (`src/renderer/src/features/terminal/optionKey.ts`) | unit | 1:1 to INP-01, INP-02 | `tests/*.test.ts` | `npx vitest run` |
| pty env (`src/main/services/pty.ts` `withUtf8Locale`) | unit | INP-03 and its edge case | `tests/*.test.ts` | `npx vitest run` |
| Main wiring (`src/main/index.ts`) | none | build gate + walk | - | `npm run typecheck` |
| xterm wiring, React components (`registry.ts`, `*.tsx`) | none | build gate + walk (repo has no DOM test setup) | - | `npm run typecheck` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | After tasks with unit tests only | `npm test` |
| Full | After tasks with e2e/integration tests | `npm test` |
| Build | After wiring, components, or the last task of a phase | `npm run typecheck && npm test` |

---

## Execution Plan

### Phase 1: Links

```
T1 → T2
T1 → T3
T4 → T5
```

### Phase 2: Input

```
T6 → T7
T8
```

---

## Task Breakdown

### T1: Link rules

**What**: `isExternalUrl(url)` (true only for `http:`, `https:`, `mailto:` with something after the scheme) and `navigationAction(url, appUrl)` returning `'allow'` for URLs inside the app, `'open'` for external URLs and `'block'` for the rest.
**Where**: `src/shared/links.ts`
**Depends on**: None
**Reuses**: regex in `shell:openUrl` (`src/main/index.ts`)
**Requirement**: LNK-01, LNK-04

**Done when**:

- [x] `tests/links-and-input.test.ts` covers http, https, mailto accepted; file, javascript, about:blank, empty and scheme-only rejected; in-app URL allowed, external http(s) opened, other external blocked
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T2: Main window opens external links and never navigates away

**What**: `shell:openUrl` and `setWindowOpenHandler` use `isExternalUrl`; new `will-navigate` handler uses `navigationAction` to cancel navigation and open external URLs.
**Where**: `src/main/index.ts`
**Depends on**: T1
**Reuses**: `setWindowOpenHandler` block
**Requirement**: LNK-04

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T3: Terminal OSC 8 links open in the browser

**What**: `linkHandler: { activate: (_e, uri) => call('shell:openUrl', uri) }` in the `Terminal` options.
**Where**: `src/renderer/src/features/terminal/registry.ts`
**Depends on**: T1
**Reuses**: `WebLinksAddon` callback
**Requirement**: LNK-02

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T4: ExternalLink component

**What**: `ExternalLink` renders `<a>` whose click prevents the default navigation and calls `shell:openUrl` with its `href`.
**Where**: `src/renderer/src/components/ui.tsx`
**Depends on**: None
**Reuses**: `call` from `lib/api`
**Requirement**: LNK-03

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T5: Markdown links use ExternalLink

**What**: `components={{ a: ExternalLink }}` on the `Markdown` of the session detail and of the decisions panel.
**Where**: `src/renderer/src/features/sessions/SessionDetail.tsx`, `src/renderer/src/features/decisions/DecisionsPanel.tsx` (same one-line change)
**Depends on**: T4
**Reuses**: `ExternalLink`
**Requirement**: LNK-03

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T6: Option-key rule

**What**: `optionChar(ev)` returns the character to send when a keydown with Option (no ⌘, no ⌃) produced "ç" or "Ç", else null.
**Where**: `src/renderer/src/features/terminal/optionKey.ts`
**Depends on**: None
**Reuses**: none
**Requirement**: INP-01, INP-02

**Done when**:

- [x] `tests/links-and-input.test.ts` covers Option+C → "ç", Option+Shift+C → "Ç"; Option+P ("π"), Option+T ("†"), Option+← , Option+E ("Dead"), Option+1 ("¡"), plain "ç" without Option, ⌘/⌃ with Option, and keyup → null
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T7: Terminal sends ç/Ç for Option+C

**What**: `attachCustomKeyEventHandler` writes `optionChar(ev)` to the pty and stops xterm when it returns a character.
**Where**: `src/renderer/src/features/terminal/registry.ts`
**Depends on**: T6
**Reuses**: Shift+Enter branch of the same handler
**Requirement**: INP-01

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T8: pty gets a UTF-8 locale

**What**: `withUtf8Locale(env)`: if the effective locale (`LC_ALL`, then `LC_CTYPE`, then `LANG`) is not UTF-8, drop non-UTF-8 `LC_ALL`/`LC_CTYPE` and set `LANG=en_US.UTF-8`; otherwise unchanged. Used in `spawn`.
**Where**: `src/main/services/pty.ts`
**Depends on**: None
**Reuses**: `cleanEnv`
**Requirement**: INP-03

**Done when**:

- [x] `tests/links-and-input.test.ts` covers unset → `en_US.UTF-8`; `LANG=pt_BR.UTF-8` kept; `LANG=C` replaced; `LC_ALL=pt_BR.UTF-8` with no LANG kept; `LC_ALL=C`/`LC_CTYPE=POSIX` removed with a UTF-8 LANG kept or `en_US.UTF-8` set; lowercase `utf8` accepted
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: unit
**Gate**: build

---

## Checks

**C1** - Only http, https and mailto URLs count as external links; file, javascript, about and empty do not (LNK-01, AC 4)
Proof: `npx vitest run tests/links-and-input.test.ts -t "external url schemes"`

**C2** - An empty URL opens nothing (LNK-01, edge case 2)
Proof: `npx vitest run tests/links-and-input.test.ts -t "empty url"`

**C3** - Clicking an OSC 8 hyperlink and a plain URL in the terminal opens the browser (LNK-02, AC 1-2)
Proof: walk - in a Claude tab, ask for a markdown link and a bare URL; both clicks open the browser

**C4** - A link in the session detail Markdown and in a decision body opens in the browser and the app stays on screen (LNK-03, AC 3)
Proof: walk - session detail with a link in Claude's answer, and a decision whose body has a link; each click opens the browser, the window keeps the panel

**C5** - A navigation to an external URL is cancelled; http(s) opens outside, file/javascript/invalid are blocked; in-app URLs are allowed (LNK-04, AC 5)
Proof: `npx vitest run tests/links-and-input.test.ts -t "window navigation"`

**C6** - Option+C sends "ç" and Option+Shift+C sends "Ç", and xterm stops so no ESC c follows (INP-01, AC 1-2)
Proof: `npx vitest run tests/links-and-input.test.ts -t "option c"`

**C7** - Option+P, Option+T, Option+arrows, ASCII and dead keys stay Meta (INP-02, AC 3-5)
Proof: `npx vitest run tests/links-and-input.test.ts -t "option meta kept"`

**C8** - Without a UTF-8 locale the pty gets `LANG=en_US.UTF-8`; an existing UTF-8 locale is kept (INP-03, AC 6-7)
Proof: `npx vitest run tests/links-and-input.test.ts -t "utf-8 locale"`

**C9** - A non-UTF-8 `LC_ALL`/`LC_CTYPE` is removed; a UTF-8 `LANG` stays, otherwise `LANG=en_US.UTF-8` (INP-03, edge case 1)
Proof: `npx vitest run tests/links-and-input.test.ts -t "lc_all c"`

**C10** - A mailto navigation with an address opens in the mail client; an empty mailto is blocked (LNK-05, edge case 3)
Proof: `npx vitest run tests/links-and-input.test.ts -t "mailto navigation"`

**C11** - Typing "ação" with Option+C in a Claude tab and a shell tab shows "ação"; Option+P, Option+T and Option+← still act as Meta; `locale` in the shell shows UTF-8 (INP-01, INP-02, INP-03)
Proof: walk - dev window from the worktree, Claude tab and shell tab

---

## Handoff

**Settled mid-build:** none
**Dispatched:** Verifier at 214cc01 (diff cfb6e6b..214cc01) - returned FAIL, 4 findings closed in 08a8bc3; no screens sub-agent (no capture binds)
**Walked:** none
