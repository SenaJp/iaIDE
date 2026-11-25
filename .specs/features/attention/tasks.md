# Attention Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: inline in `~/.claude/plans/quero-que-o-chat-dynamic-scott.md`
**Status**: Done
**Approved**: 2026-11-04 - user: "User has approved your plan." (plan-mode approval; the plan lists these components)
**Mutations**: 3
**Build**: `npm run typecheck`; `npm run build`

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec. Guidelines found: `.specs/LESSONS.md` (L-001: display rules in pure shared functions with unit tests). Samples: `tests/pomodoro.test.ts`, `tests/backgrounds-service.test.ts`, `vitest.config.mts`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Shared domain logic (`src/shared/*.ts`) | unit | All branches; 1:1 to spec ACs; every listed edge case | `tests/*.test.ts` | `npx vitest run` |
| Main services (`src/main/services/*.ts`) | unit | Every AC the service owns, temp dirs for files | `tests/*.test.ts` | `npx vitest run` |
| IPC wiring (`src/main/index.ts`, `src/shared/types.ts`) | none | build gate only | - | `npm run typecheck` |
| React components and renderer glue (`src/renderer/**`) | none | build gate + walk (repo has no DOM test setup) | - | `npm run typecheck` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | After tasks with unit tests only | `npm test` |
| Full | After tasks with e2e/integration tests | `npm test` |
| Build | After phase completion or no-test tasks | `npm run typecheck && npm test` |

---

## Execution Plan

### Phase 1: Rules and services

```
T1 → T2 → T3 → T4 → T5 → T6
```

### Phase 2: Renderer

```
T7 → T8 → T9 → T10 → T11 → T12 → T13
```

---

## Task Breakdown

### T1: Attention rules

**What**: Pure `pendingOf`, `pendingSummary`, `chatBadge`, `chatVisible`, `sortChats`, `routeAttention`, `badgeCount`, the toast queue (`pushToast`, `toastMs`) and the inbox (`pushInbox`, `readInbox`, `markAllRead`, `unreadCount`).
**Where**: `src/shared/attention.ts`
**Depends on**: None
**Reuses**: `LiveStatus` from `src/shared/types.ts`
**Requirement**: ATTN-01, ATTN-02, ATTN-03, ATTN-04, ATTN-05, ATTN-06

**Done when**:

- [x] Each rule returns the outcome its AC names
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T2: Hook bridge ignores the idle reminder

**What**: `HookEvent.notificationType` read from `notification_type`; `stateFor` keeps the previous state for `idle_prompt`.
**Where**: `src/main/services/hookBridge.ts`
**Depends on**: T1
**Reuses**: `stateFor`
**Requirement**: ATTN-01

**Done when**:

- [x] `idle_prompt` keeps state; `Notification` without a type is `waiting`
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T3: Sound choices

**What**: `SOUND_PRESETS`, `DEFAULT_SOUNDS`, `SOUND_EXTENSIONS`, `MAX_SOUND_BYTES`, `isSoundName`, `soundOptions`, `resolveSound`, `clampSounds`, `userSoundUrl`.
**Where**: `src/shared/sounds.ts`
**Depends on**: T2
**Reuses**: `isImageName` / `clampBackground` pattern from `src/shared/backgrounds.ts`
**Requirement**: ATTN-05, ATTN-06

**Done when**:

- [x] Choices, fallbacks and volume clamp follow the ACs
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T4: Notification preferences

**What**: New `notifications` fields `dockBadge`, `dockBounce`, `toasts`, `center`, `appSound`, `sounds`, their defaults and the merge in `withDefaults`.
**Where**: `src/shared/preferences.ts`
**Depends on**: T3
**Reuses**: `withDefaults` nested merge
**Requirement**: ATTN-06

**Done when**:

- [x] Old prefs get the new defaults and keep their values
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T5: User sounds service

**What**: `UserSounds` (list, import with type/size check, remove) and `resolveSoundPath` for the `iaide-sound://` scheme.
**Where**: `src/main/services/sounds.ts`
**Depends on**: T4
**Reuses**: `UserBackgrounds`, `resolveBackgroundPath`
**Requirement**: ATTN-05

**Done when**:

- [x] Import, rejection messages and removal follow the ACs
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T6: Main wiring

**What**: `attention:event` / `attention:open` events, `attention:badge` / `attention:viewing` / `sounds:*` handlers, clickable `notify()`, Dock bounce and badge, `iaide-sound` protocol, routing through `routeAttention`.
**Where**: `src/main/index.ts`
**Depends on**: T5
**Reuses**: `notify`, `send`, `protocol.handle` background pattern
**Requirement**: ATTN-03, ATTN-04, ATTN-05

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T7: Renderer attention state

**What**: `seen`, `inbox`, `toasts` slices with `markSeen`, `pushAttention`, `readInbox`, `markAllRead`, `clearInbox`, `dismissToast`.
**Where**: `src/renderer/src/store.ts`
**Depends on**: None (Phase 1)
**Reuses**: attention rules from T1
**Requirement**: ATTN-01, ATTN-03

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T8: Sound player

**What**: `playSound(choice, volume, files)` with WebAudio presets and `Audio` for files.
**Where**: `src/renderer/src/lib/sound.ts`
**Depends on**: T7
**Reuses**: `resolveSound`, `SOUND_PRESETS`
**Requirement**: ATTN-05

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T9: Attention controller

**What**: `useAttention()` hook: subscribes to `attention:event` / `attention:open`, marks the viewed chat seen, reports viewing and the Dock count to main, plays sounds. Mounted in `App.tsx`.
**Where**: `src/renderer/src/features/notifications/useAttention.ts`
**Depends on**: T8
**Reuses**: `openChat`, `api.on`, `call`
**Requirement**: ATTN-01, ATTN-03, ATTN-04, ATTN-05

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T10: Sidebar highlight

**What**: Chat rows styled by `pendingOf`/`chatBadge`, sorted by `sortChats`, kept by `chatVisible`; worktree strip tint; project counter; bell host.
**Where**: `src/renderer/src/features/sidebar/ChatList.tsx`
**Depends on**: T9
**Reuses**: `stateColor`, `pulse-wait`
**Requirement**: ATTN-02

**Done when**:

- [x] Walk: a waiting chat in another worktree turns amber, moves to the top, the project shows its count
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T11: Toasts

**What**: Toast stack (max 3, timers, hover pause, "Abrir chat", ✕), mounted in `App.tsx`.
**Where**: `src/renderer/src/features/notifications/Toasts.tsx`
**Depends on**: T10
**Reuses**: `toastMs`, `openChat`
**Requirement**: ATTN-03

**Done when**:

- [x] Walk: a toast appears and "Abrir chat" opens the chat
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T12: Notification center

**What**: Bell with unread count and popover with items, "Marcar todas como lidas" and "Limpar", in the sidebar header.
**Where**: `src/renderer/src/features/notifications/NotificationCenter.tsx`
**Depends on**: T11
**Reuses**: `unreadCount`, `ago`, `openChat`
**Requirement**: ATTN-03

**Done when**:

- [x] Walk: bell counts, item opens the chat, buttons clear
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T13: Preferências section

**What**: "Notificações" groups: Quando avisar, No sistema, No app, Sons (choice per event, preview, import, remove, volume).
**Where**: `src/renderer/src/features/settings/PreferencesView.tsx`
**Depends on**: T12
**Reuses**: `Section`, `Toggle`, `Slider`, `savePrefs`
**Requirement**: ATTN-05, ATTN-06

**Done when**:

- [x] Walk: each toggle stops its channel; sounds pick, preview, import, remove (in-app toggles and Dock count walked; `enabled`/`sound`/`whenFocused`/`dockBounce` act in main and are proven by C23, C27, C31)
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

## Checks

**C1** - A chat in state `waiting` is pending `waiting` (ATTN-01, AC 1)
Proof: `npx vitest run tests/attention.test.ts -t "waiting state is pending waiting"`

**C2** - A `Stop` newer than the last view is pending `unread` (ATTN-01, AC 2)
Proof: `npx vitest run tests/attention.test.ts -t "stop newer than seen is unread"`

**C3** - Viewing after the `Stop` clears the pending (ATTN-01, AC 3)
Proof: `npx vitest run tests/attention.test.ts -t "seen after stop clears unread"`

**C46** - A Stop on the chat on screen is seen as it lands, never unread (ATTN-01, AC 3)
Proof: `npx vitest run tests/attention.test.ts -t "stop while viewing is not pending"`

**C4** - `running`, `exited` and idle without `Stop` are not pending (ATTN-01, AC 4)
Proof: `npx vitest run tests/attention.test.ts -t "running exited and plain idle are not pending"`

**C5** - `Notification` with `idle_prompt` keeps the previous state (ATTN-01, AC 5)
Proof: `npx vitest run tests/hook-bridge.test.ts -t "idle_prompt keeps the previous state"`

**C6** - The summary counts `waiting` and `unread` apart, in total and per worktree (ATTN-01, AC 6)
Proof: `npx vitest run tests/attention.test.ts -t "summary counts waiting and unread"`

**C45** - The idle reminder fires no channel; permission prompts, untyped notifications and Stop do (ATTN-01, AC 7)
Proof: `npx vitest run tests/attention.test.ts -t "idle reminder announces nothing"`

**C7** - A waiting chat row is labelled "Aguardando você" with the wait tone (ATTN-02, AC 1)
Proof: `npx vitest run tests/attention.test.ts -t "waiting badge"`

**C8** - An unread chat row is labelled "Nova resposta" with the run tone (ATTN-02, AC 2)
Proof: `npx vitest run tests/attention.test.ts -t "unread badge"`

**C9** - Chats sort waiting, unread, pinned, then most recent (ATTN-02, AC 3)
Proof: `npx vitest run tests/attention.test.ts -t "sorts waiting unread pinned recent"`

**C10** - A pending chat is listed outside the open worktree (ATTN-02, AC 4)
Proof: `npx vitest run tests/attention.test.ts -t "pending chats stay visible"`

**C11** - A worktree with a waiting chat has an amber row (ATTN-02, AC 5)
Proof: walk - chat A waiting while worktree B is open: A's worktree row has the amber tint

**C12** - The project header counts its pending chats (ATTN-02, AC 6)
Proof: `npx vitest run tests/attention.test.ts -t "summary filters by worktree paths"`

**C13** - A terminal tab whose chat is pending shows the chat row's dot (ATTN-02, AC 7)
Proof: walk - worktree with two tabs, the inactive one finishes: its tab shows the solid run dot

**C14** - A toast shows only with the window focused and the chat not viewed (ATTN-03, AC 1)
Proof: `npx vitest run tests/attention.test.ts -t "toast only when focused and not viewing"`

**C15** - "Abrir chat" on a toast opens the chat and closes the toast (ATTN-03, AC 2)
Proof: walk - toast from chat A, click "Abrir chat": chat A tab active, toast gone

**C16** - At most 3 toasts, the oldest drops (ATTN-03, AC 3)
Proof: `npx vitest run tests/attention.test.ts -t "toast queue keeps the 3 newest"`

**C17** - A toast lasts 10 s for attention and 6 s for stop (ATTN-03, AC 4)
Proof: `npx vitest run tests/attention.test.ts -t "toast lasts 10s for attention and 6s for stop"`

**C18** - The center keeps unread items, 50 newest, never for the viewed chat (ATTN-03, AC 5)
Proof: `npx vitest run tests/attention.test.ts -t "inbox keeps the 50 newest"`

**C19** - The bell shows the count of unread center items (ATTN-03, AC 6)
Proof: `npx vitest run tests/attention.test.ts -t "unread count"`

**C20** - A center item opens its chat and becomes read (ATTN-03, AC 7)
Proof: walk - open the bell, click chat A's item: chat A opens, the bell count drops by 1

**C21** - Viewing a chat marks its center items read (ATTN-03, AC 8)
Proof: `npx vitest run tests/attention.test.ts -t "reading a session marks its items read"`

**C22** - "Marcar todas como lidas" reads all (ATTN-03, AC 9)
Proof: `npx vitest run tests/attention.test.ts -t "mark all read"`

**C49** - "Limpar" empties the center (ATTN-03, AC 9)
Proof: walk - bell with items, click "Limpar": the popover shows "Nenhuma notificação" and the bell shows no count

**C23** - Desktop fires when enabled and (whenFocused or unfocused) (ATTN-04, AC 1)
Proof: `npx vitest run tests/attention.test.ts -t "desktop follows enabled and focus"`

**C24** - Clicking a desktop notification brings IAide forward on that chat (ATTN-04, AC 2)
Proof: `npx vitest run tests/notify-click.test.ts -t "click brings the window forward on the chat"`

**C25** - The Dock count is waiting + unread (ATTN-04, AC 3)
Proof: `npx vitest run tests/attention.test.ts -t "badge counts waiting only"` (superseded by quiet-attention QA-03: the Dock counts waiting only)

**C26** - No Dock count when `dockBadge` is off (ATTN-04, AC 4)
Proof: `npx vitest run tests/attention.test.ts -t "badge is 0 when dockBadge is off"`

**C27** - The Dock bounces only for attention with the window unfocused (ATTN-04, AC 5)
Proof: `npx vitest run tests/attention.test.ts -t "bounce only for attention when unfocused"`

**C28** - Each event offers Nenhum, the 5 presets and the imported files (ATTN-05, AC 1)
Proof: `npx vitest run tests/sounds.test.ts -t "options list none presets and files"`

**C29** - The app sound plays the event's choice at the chosen volume unless viewing (ATTN-05, AC 2)
Proof: `npx vitest run tests/attention.test.ts -t "app sound plays the chosen sound unless viewing"`

**C30** - No app sound for "Nenhum" or with `appSound` off (ATTN-05, AC 3)
Proof: `npx vitest run tests/attention.test.ts -t "no app sound for none or appSound off"`

**C31** - The desktop notification is silent when the app sound plays (ATTN-05, AC 4)
Proof: `npx vitest run tests/attention.test.ts -t "desktop is silent when the app sound plays"`

**C32** - An allowed file up to 5 MB is copied and listed (ATTN-05, AC 5)
Proof: `npx vitest run tests/sounds-service.test.ts -t "imports an allowed file"`

**C33** - Other extensions and files over 5 MB are refused with the spec messages (ATTN-05, AC 6)
Proof: `npx vitest run tests/sounds-service.test.ts -t "rejects other types and big files"`

**C34** - ▶ plays the event's chosen sound (ATTN-05, AC 7)
Proof: walk - Preferências › Sons, pick `ping` for "aguardando" and press ▶: ping plays

**C35** - An unknown preset or missing file falls back to the event default (ATTN-05, AC 8)
Proof: `npx vitest run tests/sounds.test.ts -t "unknown choice falls back to the default"`

**C36** - Removing a file deletes it and its events fall back (ATTN-05, AC 9)
Proof: `npx vitest run tests/sounds-service.test.ts -t "remove deletes the file"`

**C37** - Defaults match the spec list (ATTN-06, AC 1)
Proof: `npx vitest run tests/sounds.test.ts -t "notification defaults"`

**C38** - Old prefs get the new fields and keep saved values (ATTN-06, AC 2)
Proof: `npx vitest run tests/sounds.test.ts -t "old prefs get the new fields"`

**C39** - A trigger turned off blocks every channel for that event (ATTN-06, AC 3)
Proof: `npx vitest run tests/attention.test.ts -t "trigger off blocks every channel"`

**C40** - Volume clamps to 0–100, rounded (ATTN-06, AC 4)
Proof: `npx vitest run tests/sounds.test.ts -t "volume clamps"`

**C41** - "Testar" in "No app" shows a test toast and plays the waiting sound (ATTN-06, AC 5)
Proof: walk - Preferências › No app › Testar: toast "IAide" shows and the waiting sound plays

**C42** - `Notification` without `notification_type` is waiting (edge cases)
Proof: `npx vitest run tests/hook-bridge.test.ts -t "notification without type is waiting"`

**C43** - "Abrir chat" for a chat with no open tab resumes it (edge cases)
Proof: walk - close chat A's tab after it finishes, click its center item: a new tab resumes chat A

**C47** - With the window closed the desktop notification plays the system sound (edge cases)
Proof: `npx vitest run tests/attention.test.ts -t "without a window the system sound plays"`

**C48** - A click with the window closed opens a new window on that chat (edge cases)
Proof: `npx vitest run tests/notify-click.test.ts -t "click with the window closed opens a new one on the chat"`

**C44** - In-app channels do not depend on desktop notifications (edge cases)
Proof: `npx vitest run tests/attention.test.ts -t "in-app channels ignore desktop settings"`

---

## Handoff

**Settled mid-build:** none
**Dispatched:** batch worker 1 (Phase 1, T1-T6) from `d9e4ce1` - returned, T1-T6 at `c8ea1cf`; batch worker 2 (Phase 2, T7-T13) from `c8ea1cf` - returned at `2822031`; Verifier over `d9e4ce1..HEAD` after `docs(attention): record proofs`
**Walked:** 2026-11-04, built app (`npm run build`) with `IAIDE_USER_DATA=<scratch profile>` and an `IAIDE_DRIVER` script: scratch git repo with worktrees `main` and `feature-b`, fake tabs in the store, real `live:status` / `attention:event` IPC sent from main. P1 destaque: waiting chat in `main` turns amber with "Aguardando você", moves above its sibling, worktree row tinted, project pill counts 3; inactive finished tab shows the cyan dot (`/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/a1bd6b95-44a6-4a2c-8c58-85ebe0e7aa1b/scratchpad/walk/t10-waiting.png`). P1 no app: 3 toasts, hover pauses 7 s, "Abrir chat" opens worktree `main` on that tab and drops the toast; bell shows 3, item opens its chat (count 2), item with no tab resumes in a new tab, "Marcar todas como lidas" -> 0, "Limpar" -> "Nenhuma notificação" (`t11-*.png`, `t12-*.png`). P1 sons/config: "Testar" shows the "IAide" toast + chime; Ping ▶ plays; .txt import -> "Escolha um som mp3, wav, ogg, m4a, aac ou aiff"; .wav import listed and played on a stop event through `iaide-sound://`; remove resets "terminar" to Suave; toggles toasts/center/appSound/onStop each stop their channel; Dock count 2 -> 0 with dockBadge off -> 2 -> 1 when waiting goes running (`t13-*.png`). C24 is not drivable by the driver (macOS banner click); its click handler moved to `openFromNotification` and is proven by unit tests (C24, C48).
