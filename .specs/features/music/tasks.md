# Music Player Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: inline in `~/.claude/plans/quero-a-possibilidade-de-shiny-cookie.md`
**Status**: Done
**Approved**: 2026-11-04 - user: "User has approved your plan." (plan-mode approval; the plan lists these steps, one per section)
**Mutations**: 3
**Build**: `npm run typecheck`; `npm run build`

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec. Guidelines found: none - strong defaults applied. Samples: `tests/pomodoro.test.ts`, `tests/backgrounds.test.ts`, `vitest.config.mts`. Lesson L-001 applied: display and transition rules live in `src/shared/music.ts`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Shared domain logic (`src/shared/*.ts`) | unit | All branches; 1:1 to spec ACs; every listed edge case | `tests/*.test.ts` | `npx vitest run` |
| Renderer CSP (`src/renderer/index.html`) | unit | `media-src` matches the catalog origins exactly | `tests/music.test.ts` | `npx vitest run` |
| React components and the audio engine (`src/renderer/src/**`) | none | build gate + walk (repo has no DOM test setup; Web Audio has no node runtime) | - | `npm run typecheck` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | After tasks with unit tests only | `npm test` |
| Full | After tasks with e2e/integration tests | `npm test` |
| Build | After phase completion or no-test tasks | `npm run typecheck && npm test && npm run build` |

---

## Execution Plan

### Phase 1: Domain, wiring and UI

```
T1 → T2 → T3 → T4 → T5 → T6
```

---

## Task Breakdown

### T1: Music domain

**What**: Catalog `STATIONS` and categories, `clampMusic`, `musicReducer` (select/play/pause/playing/waiting/error), `musicView` (null when disabled; name, label, flags), `fillBrownNoise`, `stationOrigins`.
**Where**: `src/shared/music.ts`
**Depends on**: None
**Reuses**: `clampSettings` shape from `src/shared/pomodoro.ts`
**Requirement**: MUSIC-01, MUSIC-02, MUSIC-03, MUSIC-04

**Done when**:

- [x] Every check C1-C8, C11-C17, C21, C23-C25, C27, C28 has a passing test in `tests/music.test.ts`
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T2: Music preferences

**What**: `MusicSettings` and `Preferences.music`; `music: DEFAULT_MUSIC` default and `clampMusic` merge in `withDefaults`.
**Where**: `src/shared/preferences.ts`
**Depends on**: T1
**Reuses**: `withDefaults` pomodoro merge
**Requirement**: MUSIC-03

**Done when**:

- [x] Stored prefs without `music` get the defaults (C18)
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T3: CSP media-src

**What**: `media-src 'self'` plus each catalog origin in the renderer CSP.
**Where**: `src/renderer/index.html`
**Depends on**: T2
**Reuses**: `stationOrigins` from T1
**Requirement**: MUSIC-05

**Done when**:

- [x] Test reads `index.html` and compares `media-src` to `'self'` + `stationOrigins()` (C26)
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T4: Audio engine

**What**: Module singleton driving one `HTMLAudioElement` for streams and an `AudioContext` brown-noise loop, state through `musicReducer`, `usePlayer()` hook.
**Where**: `src/renderer/src/lib/player.ts`
**Depends on**: T3
**Reuses**: `musicReducer`, `fillBrownNoise`
**Requirement**: MUSIC-01, MUSIC-02, MUSIC-04

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: none
**Gate**: build

---

### T5: Music sidebar widget

**What**: `MusicWidget` (station, status, play/pause, popover with grouped stations and volume), mounted under `PomodoroWidget` in the sidebar footer.
**Where**: `src/renderer/src/features/music/MusicWidget.tsx`
**Depends on**: T4
**Reuses**: `IconButton`, `savePrefs`, outside-click popover from `ProjectColor` (volume saves after a 300 ms rest instead of `leadingThrottle`: a leading save would drag the live volume back mid-drag)
**Requirement**: MUSIC-01, MUSIC-03, MUSIC-04

**Done when**:

- [x] Walk: pick a station, pause, play, volume
- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: none
**Gate**: build

---

### T6: Music preferences section

**What**: "Música" section in Preferências with the "Mostrar o player na barra lateral" toggle.
**Where**: `src/renderer/src/features/settings/PreferencesView.tsx`
**Depends on**: T5
**Reuses**: `Section`, `Toggle`, `savePrefs`
**Requirement**: MUSIC-03

**Done when**:

- [x] Walk: toggle off hides the widget and stops the sound (C22)
- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: none
**Gate**: build

---

## Checks

**C1** - Categories are Lofi, Ruído, Música in that order, each with at least one station (MUSIC-01, AC 1)
Proof: `npx vitest run tests/music.test.ts -t "categories in order"`

**C2** - Ruído offers "Ruído marrom" (MUSIC-01, AC 2)
Proof: `npx vitest run tests/music.test.ts -t "noise category offers brown noise"`

**C3** - Selecting a station makes it current and starts loading it (MUSIC-01, AC 3)
Proof: `npx vitest run tests/music.test.ts -t "select plays the chosen station"`

**C4** - Loading shows the station name and "Carregando…" (MUSIC-01, AC 4)
Proof: `npx vitest run tests/music.test.ts -t "view while loading"`

**C5** - Playing shows the station name and "Tocando" (MUSIC-01, AC 5)
Proof: `npx vitest run tests/music.test.ts -t "view while playing"`

**C6** - Pause stops and shows "Pausado" (MUSIC-01, AC 6)
Proof: `npx vitest run tests/music.test.ts -t "pause shows paused"`

**C7** - Play from paused or idle loads the current station (MUSIC-01, AC 7)
Proof: `npx vitest run tests/music.test.ts -t "play resumes the current station"`

**C8** - Idle shows the station name and its category name (MUSIC-01, AC 8)
Proof: `npx vitest run tests/music.test.ts -t "idle view shows the category"`

**C9** - Changing screens keeps the audio playing (MUSIC-01, AC 9)
Proof: walk - tocar "Box Lofi", abrir Preferências, Visão geral e uma worktree: o som segue e o widget mostra "Tocando"

**C10** - The player renders no video, cover or station image (MUSIC-01, AC 10)
Proof: walk - widget e lista mostram só ícones, nomes, status e volume; nenhum `<video>` ou `<img>` no DOM do widget

**C11** - Brown noise is generated locally: its station has no URL (MUSIC-02, AC 1)
Proof: `npx vitest run tests/music.test.ts -t "brown noise needs no network"`

**C30** - With the network down, "Ruído marrom" plays (MUSIC-02, AC 1)
Proof: walk - sessão com proxy para `127.0.0.1:9` (sem rede): Groove Salad "Sem conexão"; escolher "Ruído marrom": "Tocando", AudioContext `running` e tempo avançando

**C12** - Brown noise samples are finite and within -1..1 (MUSIC-02, AC 2)
Proof: `npx vitest run tests/music.test.ts -t "brown noise stays in range"`

**C13** - Mean step |x[i]-x[i-1]| is under 1/10 of the white input's (MUSIC-02, AC 3)
Proof: `npx vitest run tests/music.test.ts -t "brown noise is low frequency"`

**C14** - Buffer starts and ends with |sample| ≤ 0.001 (MUSIC-02, AC 4)
Proof: `npx vitest run tests/music.test.ts -t "brown noise loops without a click"`

**C15** - Defaults: visible, Box Lofi, volume 0.5 (MUSIC-03, AC 1)
Proof: `npx vitest run tests/music.test.ts -t "music defaults"`

**C16** - Volume clamps to 0..1; non-number becomes 0.5 (MUSIC-03, AC 2)
Proof: `npx vitest run tests/music.test.ts -t "clamps volume"`

**C17** - Unknown saved station falls back to Box Lofi (MUSIC-03, AC 3)
Proof: `npx vitest run tests/music.test.ts -t "unknown station falls back"`

**C18** - Stored prefs without `music` get the defaults (MUSIC-03, AC 4)
Proof: `npx vitest run tests/music.test.ts -t "older preferences get music defaults"`

**C19** - Moving the volume slider changes the sound now and saves it (MUSIC-03, AC 5)
Proof: walk - tocando, arrastar o volume para 20%: o som abaixa na hora; Preferências salvas têm `music.volume` 0.2

**C20** - Reopening shows the last station and volume, idle (MUSIC-03, AC 6)
Proof: walk - escolher "Drone Zone", volume 20%, fechar e reabrir: widget "Drone Zone · Música", parado, slider em 20%

**C21** - With the player off the view is null (widget hidden) (MUSIC-03, AC 7)
Proof: `npx vitest run tests/music.test.ts -t "disabled player has no view"`

**C22** - Turning the player off in Preferências hides the widget and stops the sound (MUSIC-03, AC 7)
Proof: walk - tocando, Preferências › Música › desmarcar "Mostrar o player na barra lateral": widget some e o som para

**C23** - A stream error shows "Sem conexão" flagged as error (MUSIC-04, AC 1)
Proof: `npx vitest run tests/music.test.ts -t "error shows no connection"`

**C24** - Play after an error loads the current station again (MUSIC-04, AC 2)
Proof: `npx vitest run tests/music.test.ts -t "play retries after an error"`

**C25** - Audio events while paused or idle are ignored (MUSIC-04, AC 3)
Proof: `npx vitest run tests/music.test.ts -t "late audio events are ignored"`

**C26** - CSP `media-src` is exactly `'self'` plus the catalog origins (MUSIC-05, AC 1)
Proof: `npx vitest run tests/music.test.ts -t "csp media-src matches the catalog"`

**C27** - Every stream URL is https (MUSIC-05, AC 2)
Proof: `npx vitest run tests/music.test.ts -t "streams use https"`

**C31** - The renderer sends no Referer, so SomaFM does not answer 403 (MUSIC-06, AC 1)
Proof: `npx vitest run tests/music.test.ts -t "renderer sends no referrer"`

**C32** - With the renderer served by the dev server every catalog stream plays (MUSIC-06, AC 1)
Proof: walk - `ELECTRON_RENDERER_URL=http://localhost:5173`, tocar cada uma das 10 rádios: todas "Tocando" e `currentTime` avançando

**C28** - Selecting the station already playing keeps it playing (edge cases)
Proof: `npx vitest run tests/music.test.ts -t "selecting the playing station keeps playing"`

**C29** - Switching stations stops the previous one first (edge cases)
Proof: walk - tocando "Ruído marrom", escolher "Box Lofi": só o lofi soa, o ruído para

---

## Handoff

**Settled mid-build:** 2026-11-04 - user, after the feature closed, with a screenshot of the station list over a background image: "o fundo deve ter fundo sólido para não ficar assim" - the list now paints with `--color-popover`, the theme panel color that a background image never makes translucent.
**Settled mid-build (2):** 2026-11-04 - user: "algumas rádios estão sem conexão, avalie se tem conexão realmente, se não tiver tire da lista". Every station answered 200 with audio; the 6 SomaFM ones answer 403 to a foreign `Referer`, which the dev renderer (`http://localhost:5173`) sends. No station removed; the renderer now sends no Referer (MUSIC-06).
**Dispatched:** Verifier at `88d51b1` (diff `3556dbb..88d51b1`, code = `9b972ab`) - returned FAIL, 5 findings; all closed (603be0a, b48c8b7), round 2 = `check_proofs.py --mutations`: 3 killed
**Walked:** 2026-11-04, built app (`npm run build`) launched with `IAIDE_USER_DATA=<scratch profile>` and an `IAIDE_DRIVER` script clicking the widget's aria-labelled controls; it patches `HTMLMediaElement.play` and `AudioBufferSourceNode.start/stop` to read the live `<audio>` and noise source, and measures `currentTime` over 1.5 s to prove sound is flowing. Run A (fresh profile): idle "Box Lofi · Lofi" → list › Box Lofi → "Tocando", stream `currentTime` +1.5 s; no `<video>`/`<img>`/`<audio>` in the DOM (C10). Preferências then Visão geral → still "Tocando", +1.5 s (C9). Slider to 0.2 → element volume 0.2 at once, prefs `music.volume` 0.2 after the rest (C19). Pausar → "Pausado", `src` dropped, paused. Tocar → "Tocando". Ruído marrom while lofi plays → "Tocando", AudioContext running, `<audio>` paused (C29). Drone Zone while noise plays → noise `stop()` called once, stream playing (C29). Drone Zone again → stays "Tocando", same stream. Session proxy to `127.0.0.1:9` (offline) → Groove Salad "Sem conexão" in red. Ruído marrom offline → "Tocando", context time advancing (MUSIC-02). Proxy direct → Groove Salad "Tocando". Run B (same profile, relaunched): "Drone Zone · Música", parado, slider 0.2, no audio element created (C20); Tocar → "Tocando"; Preferências › Música › uncheck "Mostrar o player na barra lateral" → widget gone, stream paused with no `src` (C22); re-check → "Drone Zone · Pausado". Walk 2026-11-04 (MUSIC-06): with `ELECTRON_RENDERER_URL=http://localhost:5173` the 6 SomaFM stations showed "Sem conexão" (MediaError 4, 403) before the fix; after `<meta name="referrer" content="no-referrer">` all 10 streams "Tocando" with `currentTime` +3 s in 3 s, in dev and in the built app (C32). Walk found the volume row scrolled out of view under the 11-station list - fixed before the T5 commit by keeping it outside the scroll area.
