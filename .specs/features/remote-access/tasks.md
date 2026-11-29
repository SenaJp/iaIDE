# Remote Access Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: `.specs/features/remote-access/design.md`
**Status**: Done
**Approved**: 2026-11-29 - user: "Aprovado"
**Mutations**: 3
**Build**: `npm run typecheck`; `npm run build`

---

## Test Coverage Matrix

> Samples: `tests/pty-hold.test.ts`, `tests/hook-bridge.test.ts` (real HTTP server in tmp), `tests/scheduler-service.test.ts`, `tests/task-store.test.ts`, `tests/sidebar-collapse.test.ts`, `vitest.config.mts` (`tests/**/*.test.ts`, node env). Guidelines: none beyond confirmed lessons L-001/L-015 (renderer rules live in `src/shared/` with unit tests) and L-030 (what the driver cannot walk is proven by a unit test of an extracted handler). Every test name starts with its requirement ID so a proof selects it with `-t "RA-NN"`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Shared rules (`src/shared/remote.ts`, `remoteTerm.ts`, `preferences.ts`) | unit | All branches; 1:1 to spec ACs; edge cases | `tests/remote-rules.test.ts`, `tests/remote-term.test.ts` | `npx vitest run` |
| Main services (`src/main/services/remote/*.ts`, `db/index.ts`) | unit / integration (real sqlite in tmp, real HTTPS/WS on port 0, fake timers) | Every AC the service owns, happy + failure paths | `tests/remote-*.test.ts` | `npx vitest run` |
| IPC wiring (`src/main/index.ts`, `src/shared/types.ts`), `electron.vite.config.ts` | none | build gate + walk | - | `npm run typecheck && npm run build` |
| React components (`src/renderer/**/*.tsx`, `src/renderer/remote/**/*.tsx`) | none | build gate + walk (repo has no DOM test setup) | - | `npm run typecheck` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | After tasks with unit tests only | `npm test` |
| Full | After tasks with integration tests (real servers) | `npm test` |
| Build | After type changes, wiring, config or components | `npm run typecheck && npm test && npm run build` |

---

## Execution Plan

### Phase 1: Shared rules

```
T1 → T2 → T3
```

### Phase 2: Main services

```
T4 → T5 → T6 → T7 → T8
```

### Phase 3: Server

```
T9 → T10 → T11 → T12
```

### Phase 4: Desktop wiring and screens

```
T13 → T14 → T15
```

### Phase 5: Phone client

```
T16 → T17 → T18 → T19 → T20
```

---

## Task Breakdown

### T1: Input and connection rules ✅

**What**: `QUICK_KEYS`, `keyBytes`, `promptBytes`, `promptCheck` (`PROMPT_MAX = 20000`), `deviceName`, `backoffMs`, `connReducer` in `src/shared/remote.ts`.
**Where**: `src/shared/remote.ts`
**Depends on**: None
**Reuses**: style of `src/shared/waitReason.ts`
**Requirement**: RA-15, RA-34, RA-35, RA-36, RA-40, RA-41, RA-42

**Done when**:

- [x] Tests `RA-15`, `RA-34`, `RA-35`, `RA-36`, `RA-40`, `RA-41`, `RA-42` in `tests/remote-rules.test.ts` pass
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(remote): input and connection rules`

---

### T2: List, conversation and modal view rules ✅

**What**: `groupTabs`, `EMPTY_TABS`, `conversationItems`, `waitStrip`, `chatAfterExit`, `recentToResume`, `setupUrl`, `pairUrl`, `modalView`, `lastSeenText`, `revokeConfirm` and the fixed texts in `src/shared/remote.ts`.
**Where**: `src/shared/remote.ts`
**Depends on**: T1
**Reuses**: `liveLabel`/`waitLabel` (`src/shared/waitReason.ts`), `inside` (`src/shared/attention.ts`)
**Requirement**: RA-10, RA-11, RA-12, RA-21, RA-22, RA-25, RA-27, RA-29, RA-37, RA-39, RA-44

**Done when**:

- [x] Tests with those IDs in `tests/remote-rules.test.ts` pass
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(remote): list, conversation and modal rules`

---

### T3: Terminal line transport ✅

**What**: `Span`/`Line`/`Patch` types, `diffLines`, `applyPatch`, `colorCss` in `src/shared/remoteTerm.ts`.
**Where**: `src/shared/remoteTerm.ts`
**Depends on**: T2
**Reuses**: none
**Requirement**: RA-31, RA-32

**Done when**:

- [x] `applyPatch(a, diffLines(a, b))` equals `b` for growth, change in the middle, top trim and full replace
- [x] Tests `RA-31`, `RA-32` in `tests/remote-term.test.ts` pass
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(remote): terminal line diff and patch`

---

### T4: Device store and its migration ✅

**What**: Migration `remote_devices` and `DeviceStore` (`add`, `verify` marking `last_seen`, `list`, `revoke`) storing only `sha256(secret)`.
**Where**: `src/main/services/remote/devices.ts` (+ one migration entry in `src/main/db/index.ts`)
**Depends on**: None (Phase 1 complete)
**Reuses**: `openDb` migrations (`src/main/db/index.ts`)
**Requirement**: RA-15, RA-18, RA-19, RA-23, RA-24

**Done when**:

- [x] Tests `RA-18`, `RA-23`, `RA-24` and `RA-19 device` in `tests/remote-devices.test.ts` pass against a real sqlite in tmp
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(remote): paired device store`

---

### T5: Pairing tokens ✅

**What**: `PairingTokens` with `current()` (32 random bytes base64url, 5 min) and `consume(token, ip)` (single use, `limited` after 5 invalid per IP per 60 s).
**Where**: `src/main/services/remote/tokens.ts`
**Depends on**: T4
**Reuses**: injected `now` pattern (`SchedulerService`)
**Requirement**: RA-14, RA-16, RA-17

**Done when**:

- [x] Tests `RA-14`, `RA-16`, `RA-17` in `tests/remote-pairing.test.ts` pass
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(remote): single-use pairing tokens`

---

### T6: Certificates and iOS profile ✅

**What**: `lanAddresses`, `RemoteCerts` (CA once, sealed key; leaf per address set) and `mobileconfig`; add `node-forge@1.4.3` and `@types/node-forge@1.3.14` as devDependencies.
**Where**: `src/main/services/remote/certs.ts`
**Depends on**: T5
**Reuses**: `kv` persistence via injected `load/save`
**Requirement**: RA-05, RA-06, RA-07, RA-12, RA-13

**Done when**:

- [x] Tests `RA-05`, `RA-06`, `RA-07`, `RA-12 addresses`, `RA-13 profile` in `tests/remote-certs.test.ts` pass; leaf verifies against the CA with `crypto.X509Certificate.verify`
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(remote): iaIDE CA, leaf certificate and iOS profile`

---

### T7: Terminal mirror ✅

**What**: `TermMirror` (`@xterm/headless@6.0.0`, scrollback 5000, throttled patches while subscribed) and exported `reflow(buffer)`; add `@xterm/headless@6.0.0` as devDependency.
**Where**: `src/main/services/remote/mirror.ts`
**Depends on**: T6
**Reuses**: `diffLines` (T3)
**Requirement**: RA-31, RA-32

**Done when**:

- [x] Tests `RA-31 reflow`, `RA-31 mirror`, `RA-32 patch` in `tests/remote-mirror.test.ts` pass (the mirror has no API that sizes the PTY; RA-33 is proven at the WS boundary in T11)
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(remote): headless terminal mirror`

---

### T8: Preference `remoteAccess` ✅

**What**: `Preferences.remoteAccess: boolean`, default `false`, kept by `withDefaults`.
**Where**: `src/shared/preferences.ts` (+ field in `src/shared/types.ts`)
**Depends on**: T7
**Reuses**: `withDefaults`
**Requirement**: RA-01, RA-02

**Done when**:

- [x] Test `RA-02 preference` in `tests/remote-rules.test.ts` passes (default off; `true` survives `withDefaults`; non-boolean → `false`)
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(remote): remoteAccess preference`

---

### T9: Setup HTTP listener ✅

**What**: `RemoteServer` skeleton with `listen/close` and the port-47101 handler (`/`, `/ca.mobileconfig`, else 404); `log` injected.
**Where**: `src/main/services/remote/server.ts`
**Depends on**: None (Phase 2 complete)
**Reuses**: `node:http` style of `hookBridge.ts`
**Requirement**: RA-08, RA-13, RA-04

**Done when**:

- [x] Tests `RA-08`, `RA-13 page`, `RA-04 server` in `tests/remote-server.test.ts` pass (real listeners on free ports)
- [x] Gate check passes: `npm test`

**Tests**: integration
**Gate**: full

**Commit**: `feat(remote): setup listener serving the CA profile`

---

### T10: HTTPS routes and cookie auth ✅

**What**: HTTPS listener with static routes, `POST /api/pair`, cookie check, `/api/state`, `/api/timeline/:id`, `/api/recent`, `/api/open`, `setLeaf`.
**Where**: `src/main/services/remote/server.ts`
**Depends on**: T9
**Reuses**: `DeviceStore`, `PairingTokens`, `RemoteCerts`, injected `RemoteApi`
**Requirement**: RA-15, RA-16, RA-17, RA-19, RA-24, RA-25, RA-44, RA-45, RA-06, RA-47

**Done when**:

- [x] Tests `RA-15 pair`, `RA-16 pair`, `RA-17 pair`, `RA-19 api`, `RA-24 api`, `RA-44 api`, `RA-45 api`, `RA-06 server`, `RA-47 pair` pass with `fetch` trusting the test CA
- [x] Gate check passes: `npm test`

**Tests**: integration
**Gate**: full

**Commit**: `feat(remote): https api with device cookie`

---

### T11: WebSocket channel ✅

**What**: `/ws` with cookie + Origin checks, `watch`/`unwatch` (term snapshot + patches), `prompt`/`key` writes, `broadcast`, `disconnect(deviceId)`.
**Where**: `src/main/services/remote/server.ts`
**Depends on**: T10
**Reuses**: `TermMirror.subscribe`, `promptBytes`, `keyBytes`, `promptCheck`; add `ws@8.23.0`, `@types/ws@8.18.2` devDependencies
**Requirement**: RA-19, RA-20, RA-23, RA-26, RA-30, RA-32, RA-33, RA-34, RA-36, RA-38, RA-39, RA-47

**Done when**:

- [x] Tests `RA-19 ws`, `RA-20`, `RA-23 ws`, `RA-26`, `RA-30`, `RA-32 ws`, `RA-33 ws`, `RA-34 ws`, `RA-36 ws`, `RA-38`, `RA-39 ws`, `RA-47 ws`, `RA-03 server` pass
- [x] Gate check passes: `npm test`

**Tests**: integration
**Gate**: full

**Commit**: `feat(remote): websocket channel for terminals and events`

---

### T12: On/off controller ✅

**What**: `RemoteAccess.apply(enabled)`, `status()`, address watch every 30 s swapping the leaf.
**Where**: `src/main/services/remote/access.ts`
**Depends on**: T11
**Reuses**: `RemoteServer`, `RemoteCerts`, `lanAddresses`
**Requirement**: RA-01, RA-02, RA-03, RA-04, RA-06

**Done when**:

- [x] Tests `RA-01`, `RA-02`, `RA-03`, `RA-04`, `RA-06 watch` in `tests/remote-access.test.ts` pass (real listeners, fake timers for the 30 s watch)
- [x] Gate check passes: `npm test`

**Tests**: integration
**Gate**: full

**Commit**: `feat(remote): remote access on/off controller`

---

### T13: Main wiring and IPC ✅

**What**: Build `RemoteApi` from the handlers map, feed `TermMirror` from `ptyOutput` data and `pty:resize`, forward `live:status`/`index:changed`/`pty:exit`/tab changes, `remote:status`/`remote:revoke` handlers, `remote:changed`/`remote:opened` events, apply `remoteAccess` at startup and on `preferences:set`, renderer listener adding remote-opened tabs without focus.
**Where**: `src/main/index.ts` (+ IPC types in `src/shared/types.ts`, listener in `src/renderer/src/features/remote/actions.ts`, `addRemoteTerminal` in `store.ts`, rule `activeAfterRemoteOpen` in `src/shared/remote.ts`, `RemoteServer.revoke`)
**Depends on**: None (Phase 3 complete)
**Reuses**: `tasks:run` listener (`src/renderer/src/features/tasks/actions.ts:20`)
**Requirement**: RA-02, RA-26, RA-46, RA-47

**Done when**:

- [x] Test `RA-46` in `tests/remote-rules.test.ts` (`activeAfterRemoteOpen`) and `RA-47 revoke` in `tests/remote-server.test.ts` pass
- [x] `npm run typecheck && npm test && npm run build` passes
- [x] Walk: with the toggle set in the kv, app start listens on 47100/47101

**Tests**: unit
**Gate**: build

**Commit**: `feat(remote): wire remote access into main`

---

### T14: Devices modal and sidebar button ✅

**What**: `DevicesModal.tsx` (add `qrcode-generator@2.0.4` as devDependency; off state + "Abrir Preferências", QRs via `qrcode-generator@2.0.4` SVG, address selector, fingerprint, devices with `lastSeenText`, Revogar with `revokeConfirm`, token refresh) and the `Smartphone` button in `Sidebar.tsx`.
**Where**: `src/renderer/src/features/remote/DevicesModal.tsx` (+ button in `Sidebar.tsx`)
**Depends on**: T13
**Reuses**: `modalView`, `lastSeenText`, `revokeConfirm`, `setupUrl`, `pairUrl` (T2)
**Requirement**: RA-09, RA-10, RA-11, RA-12, RA-14, RA-21, RA-22, RA-23

**Done when**:

- [x] `npm run typecheck && npm test && npm run build` passes
- [x] Walk: button opens modal; off → "Acesso remoto desligado"; on → two QRs + fingerprint

**Tests**: none
**Gate**: build

**Commit**: `feat(remote): devices modal with pairing QR`

---

### T15: Preferences section ✅

**What**: "Acesso remoto" toggle with the error line from `remote:status`.
**Where**: `src/renderer/src/features/settings/PreferencesView.tsx`
**Depends on**: T14
**Reuses**: existing toggle rows
**Requirement**: RA-02, RA-04

**Done when**:

- [x] `npm run typecheck && npm test && npm run build` passes
- [x] Walk: toggling on opens the ports; port held by another process shows "Porta 47100 em uso" and stays off

**Tests**: none
**Gate**: build

**Commit**: `feat(remote): remote access toggle in preferences`

---

### T16: Static file source ✅

**What**: `staticSource` for the server: packaged → files under `out/renderer` limited to `remote.html` and `assets/*`, no path traversal; dev → proxy to `ELECTRON_RENDERER_URL` limited to the phone client's own paths (`/remote.html`, `/remote/`, Vite's client, `node_modules`, `src/shared` via `/@fs`); wired into `index.ts` in place of the placeholder.
**Where**: `src/main/services/remote/static.ts`
**Depends on**: None (Phase 4 complete)
**Reuses**: none
**Requirement**: RA-19

**Done when**:

- [x] Test `RA-19 static` in `tests/remote-static.test.ts` passes (allowed files served, `../` and other files 404)
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(remote): static source for the phone client`

---

### T17: Phone client shell, connection and pairing ✅

**What**: Second Vite input `src/renderer/remote.html`, `src/renderer/remote/main.tsx`, `conn.ts` (fetch + WS driven by `connReducer`/`backoffMs`), `Pair.tsx` (reads `#t=`, posts token + `maxTouchPoints`), reconnect strip and unpaired screen.
**Where**: `src/renderer/remote/conn.ts` (+ `src/renderer/remote.html`, `src/renderer/remote/main.tsx`, `App.tsx`, `Pair.tsx`, `styles.css`, `types.ts`, input in `electron.vite.config.ts`, include in `tsconfig.web.json`)
**Depends on**: T16
**Reuses**: T1 rules
**Requirement**: RA-15, RA-16, RA-24, RA-40, RA-41, RA-42, RA-43

**Done when**:

- [x] `npm run typecheck && npm test && npm run build` passes and `out/renderer/remote.html` exists
- [x] Walk at 390×844: pair link → list; reused link → "QR expirado…"; server stopped → reconnect strip

**Tests**: none
**Gate**: build

**Commit**: `feat(remote): phone client shell and pairing`

---

### T18: Phone chat list, resume and new chat ✅

**What**: `List.tsx` (`groupTabs`, `EMPTY_TABS`, live updates), `Resume.tsx` (`recentToResume`), `NewChat.tsx` (project → worktree → `/api/open`).
**Where**: `src/renderer/remote/List.tsx` (+ `Resume.tsx`, `NewChat.tsx`, shared bits in `ui.tsx`, screens in `App.tsx`)
**Depends on**: T17
**Reuses**: T2 rules
**Requirement**: RA-25, RA-26, RA-27, RA-28, RA-44, RA-45, RA-46

**Done when**:

- [x] `npm run typecheck && npm test && npm run build` passes
- [x] Walk: list grouped by project with status; "Novo chat" opens a tab on the Mac without changing its active tab

**Tests**: none
**Gate**: build

**Commit**: `feat(remote): phone chat list, resume and new chat`

---

### T19: Phone conversation tab ✅

**What**: `Chat.tsx` (tabs Conversa/Terminal, closed-chat handling) and `Conversation.tsx` (`conversationItems`, markdown, follow end, refresh on `index`).
**Where**: `src/renderer/remote/Conversation.tsx` (+ `Chat.tsx`, `useFollow.ts`, wiring in `App.tsx`)
**Depends on**: T18
**Reuses**: `react-markdown`, T2 rules
**Requirement**: RA-28, RA-29, RA-30, RA-37, RA-39

**Done when**:

- [x] `npm run typecheck && npm test && npm run build` passes
- [x] Walk: open chat shows Conversa; a new answer appears within 2 s

**Tests**: none
**Gate**: build

**Commit**: `feat(remote): phone conversation tab`

---

### T20: Phone terminal tab and input bar ✅

**What**: `Terminal.tsx` (`applyPatch`, `colorCss`, wrap to width, follow end) and `InputBar.tsx` (prompt box with `promptCheck`, `QUICK_KEYS`, waiting strip).
**Where**: `src/renderer/remote/Terminal.tsx` (+ `InputBar.tsx`, `conn.watch` re-sent on reconnect, wiring in `App.tsx`)
**Depends on**: T19
**Reuses**: T1, T3 rules
**Requirement**: RA-31, RA-32, RA-34, RA-35, RA-36, RA-37, RA-43

**Done when**:

- [x] `npm run typecheck && npm test && npm run build` passes
- [x] Walk at 390×844 and 820×1180/1366: terminal wraps with no horizontal scroll; a prompt sent reaches the Mac terminal (Esc interrupting a running turn not walked; its bytes are RA-36 tests)

**Tests**: none
**Gate**: build

**Commit**: `feat(remote): phone terminal tab and input bar`

---

## Checks

**C1** - With `remoteAccess` off, `apply(false)` opens no listener (RA-01, AC 1)
Proof: `npx vitest run tests/remote-access.test.ts -t "RA-01"`

**C2** - Turning on listens HTTPS on 47100 and HTTP on 47101; the preference defaults to off and `true` survives `withDefaults` (RA-02, AC 2)
Proof: `npx vitest run tests/remote-access.test.ts tests/remote-rules.test.ts -t "RA-02"`

**C3** - Turning off closes both ports and every device socket within 1 s (RA-03, AC 3)
Proof: `npx vitest run tests/remote-access.test.ts tests/remote-server.test.ts -t "RA-03"`

**C4** - A busy port leaves access off with error "Porta <n> em uso" (RA-04, AC 4)
Proof: `npx vitest run tests/remote-access.test.ts tests/remote-server.test.ts -t "RA-04"`

**C5** - Leaf: RSA 2048, SHA-256, serverAuth, 397 days, SAN = every non-loopback non-link-local IPv4 + `<hostname>.local`, signed by "iaIDE Remote CA" (RA-05, AC 5)
Proof: `npx vitest run tests/remote-certs.test.ts -t "RA-05"`

**C6** - A changed address set gets a new leaf from the same CA, served within 30 s (RA-06, AC 6)
Proof: `npx vitest run tests/remote-certs.test.ts tests/remote-server.test.ts tests/remote-access.test.ts -t "RA-06"`

**C7** - CA created once (10 years), its key saved only sealed (RA-07, AC 7)
Proof: `npx vitest run tests/remote-certs.test.ts -t "RA-07"`

**C8** - Port 47101 answers `/` and `/ca.mobileconfig`, 404 elsewhere (RA-08, AC 8)
Proof: `npx vitest run tests/remote-server.test.ts -t "RA-08"`

**C9** - The sidebar "Aparelhos" button opens the modal "Aparelhos" (RA-09, AC 1)
Proof: `walk - click the Smartphone button in the sidebar shows the modal titled "Aparelhos"`

**C10** - Off: modal view is "Acesso remoto desligado" + "Abrir Preferências" (RA-10, AC 2)
Proof: `npx vitest run tests/remote-rules.test.ts -t "RA-10"`

**C11** - On: QR 1 `http://<ip>:47101/`, QR 2 `https://<ip>:47100/pair#t=<token>`, fingerprint shown (RA-11, AC 3)
Proof: `npx vitest run tests/remote-rules.test.ts -t "RA-11"`

**C12** - More than one address: selector shown, both URLs use the chosen one; default interface first (RA-12, AC 4)
Proof: `npx vitest run tests/remote-rules.test.ts tests/remote-certs.test.ts -t "RA-12"`

**C13** - Setup page shows the CA SHA-256 fingerprint, "Baixar certificado" and both Ajustes paths; profile is a `com.apple.security.root` payload (RA-13, AC 5)
Proof: `npx vitest run tests/remote-server.test.ts tests/remote-certs.test.ts -t "RA-13"`

**C14** - Token: 32 bytes base64url, single use, 5 min, rotated after expiry (RA-14, AC 6)
Proof: `npx vitest run tests/remote-pairing.test.ts -t "RA-14"`

**C15** - Valid pair registers the device named from UA/touch and sets `iaide_device` with `HttpOnly; Secure; SameSite=Strict; Max-Age=34560000` (RA-15, AC 7)
Proof: `npx vitest run tests/remote-server.test.ts tests/remote-rules.test.ts -t "RA-15"`

**C16** - Invalid, expired or reused token → 403 (RA-16, AC 8)
Proof: `npx vitest run tests/remote-pairing.test.ts tests/remote-server.test.ts -t "RA-16"`

**C17** - 6th invalid try from one IP within 60 s → 429 until the window ends (RA-17, AC 9)
Proof: `npx vitest run tests/remote-pairing.test.ts tests/remote-server.test.ts -t "RA-17"`

**C18** - The DB holds only `sha256(secret)`, never the secret (RA-18, AC 10)
Proof: `npx vitest run tests/remote-devices.test.ts -t "RA-18"`

**C19** - No valid cookie → `/api/*` 401, WS closed 4401; static client files served without cookie; nothing else under `out/renderer` (RA-19, AC 11)
Proof: `npx vitest run tests/remote-server.test.ts tests/remote-devices.test.ts tests/remote-static.test.ts -t "RA-19"`

**C20** - WS with a foreign `Origin` closed 4403 (RA-20, AC 12)
Proof: `npx vitest run tests/remote-server.test.ts -t "RA-20"`

**C21** - Device row: "Conectado agora" or "Último acesso dd/mm HH:MM" (RA-21, AC 13)
Proof: `npx vitest run tests/remote-rules.test.ts -t "RA-21"`

**C22** - Revoke asks "Revogar <nome>? Ele precisará escanear o QR de novo." (RA-22, AC 14)
Proof: `npx vitest run tests/remote-rules.test.ts -t "RA-22"`

**C23** - Revoked device: removed, its WS closed, its cookie 401 (RA-23, AC 15)
Proof: `npx vitest run tests/remote-devices.test.ts tests/remote-server.test.ts -t "RA-23"`

**C24** - A paired cookie reaches `/api/state` with no new pairing (RA-24, AC 16)
Proof: `npx vitest run tests/remote-devices.test.ts tests/remote-server.test.ts -t "RA-24"`

**C25** - Tabs grouped by project name, each with title and the sidebar's live label (RA-25, AC 1)
Proof: `npx vitest run tests/remote-rules.test.ts -t "RA-25"`

**C26** - Tab open/close/status change is pushed to connected devices (RA-26, AC 2)
Proof: `npx vitest run tests/remote-server.test.ts -t "RA-26"`

**C27** - No tabs → "Nenhum chat aberto no Mac." (RA-27, AC 3)
Proof: `npx vitest run tests/remote-rules.test.ts -t "RA-27"`

**C28** - Tapping a chat opens it on "Conversa" with tabs "Conversa" and "Terminal" (RA-28, AC 4)
Proof: `walk - tap a chat on the phone list at 390x844 shows the Conversa tab selected and the Terminal tab next to it`

**C29** - Conversation keeps user, assistant and "<tool>: <summary>" lines; drops thinking and tool results (RA-29, AC 5)
Proof: `npx vitest run tests/remote-rules.test.ts -t "RA-29"`

**C30** - A transcript change is forwarded to devices watching that session (RA-30, AC 6)
Proof: `npx vitest run tests/remote-server.test.ts -t "RA-30"`

**C31** - Reflow joins wrapped rows into one logical line with color spans, keeps at most 5000 lines (RA-31, AC 7)
Proof: `npx vitest run tests/remote-mirror.test.ts tests/remote-term.test.ts -t "RA-31"`

**C32** - New output reaches a watcher as a patch within 300 ms; patches rebuild the exact lines (RA-32, AC 8)
Proof: `npx vitest run tests/remote-mirror.test.ts tests/remote-term.test.ts tests/remote-server.test.ts -t "RA-32"`

**C33** - No device message resizes the PTY (RA-33, AC 9)
Proof: `npx vitest run tests/remote-server.test.ts -t "RA-33"`

**C34** - A prompt is written as `ESC[200~` + text + `ESC[201~` + `\r` (RA-34, AC 10)
Proof: `npx vitest run tests/remote-rules.test.ts tests/remote-server.test.ts -t "RA-34"`

**C35** - Empty or 20001-character prompt is refused, the latter with "Prompt muito longo"; 20000 passes (RA-35, AC 11)
Proof: `npx vitest run tests/remote-rules.test.ts -t "RA-35"`

**C36** - Each quick key writes its exact bytes (RA-36, AC 12)
Proof: `npx vitest run tests/remote-rules.test.ts tests/remote-server.test.ts -t "RA-36"`

**C37** - Waiting chat → strip with the Mac's wait reason; not waiting → none (RA-37, AC 13)
Proof: `npx vitest run tests/remote-rules.test.ts -t "RA-37"`

**C38** - Writes from two devices and the Mac reach the PTY in arrival order (RA-38, AC 14)
Proof: `npx vitest run tests/remote-server.test.ts -t "RA-38"`

**C39** - Exit of the open tab → "Chat encerrado no Mac" and back to the list (RA-39, AC 15)
Proof: `npx vitest run tests/remote-rules.test.ts tests/remote-server.test.ts -t "RA-39"`

**C40** - Drop → "Desconectado — reconectando…" and retries at 1, 2, 4, 8, 16, then 30 s (RA-40, AC 16)
Proof: `npx vitest run tests/remote-rules.test.ts -t "RA-40"`

**C41** - Reconnect hides the strip and asks for a reload of list and open chat (RA-41, AC 17)
Proof: `npx vitest run tests/remote-rules.test.ts -t "RA-41"`

**C42** - 401 → "Aparelho não pareado. Escaneie o QR em Aparelhos no iaIDE." and no more retries (RA-42, AC 18)
Proof: `npx vitest run tests/remote-rules.test.ts -t "RA-42"`

**C43** - Phone client has no horizontal page scroll at 375, 390, 820 and 1366 px and pads by the safe areas (RA-43, AC 19)
Proof: `walk - at 375, 390, 820 and 1366 px document.scrollingElement.scrollWidth equals clientWidth on list, Conversa and Terminal`

**C44** - "Retomar" lists the 20 most recent chats not open on the Mac and opens one in resume mode (RA-44, AC 1)
Proof: `npx vitest run tests/remote-rules.test.ts tests/remote-server.test.ts -t "RA-44"`

**C45** - "Novo chat" opens a new chat in the chosen worktree (RA-45, AC 2)
Proof: `npx vitest run tests/remote-server.test.ts -t "RA-45"`

**C46** - A chat opened from the device becomes a Mac tab without changing the active tab (RA-46, AC 3)
Proof: `npx vitest run tests/remote-rules.test.ts -t "RA-46"`

**C47** - Pair, connect, disconnect and revoke log `[remote] <event> <deviceId> <ip>` (RA-47, Edge Cases)
Proof: `npx vitest run tests/remote-server.test.ts -t "RA-47"`

**C48** - In `npm run dev`, `/remote.html` is the phone client's page, not the desktop's; each page stays frozen after edits (RA-48, Edge Cases)
Proof: `npx vitest run tests/remote-dev.test.ts -t "RA-48"`

**C49** - The CA carries a critical name-constraints extension (private IPv4 ranges + `.local`); a leaf it signs for 8.8.8.8 fails TLS with "permitted subtree violation" (RA-49, Edge Cases)
Proof: `npx vitest run tests/remote-certs.test.ts -t "RA-49"`

---

## Handoff

The feature's live state, written as it happens - a compaction gives no warning.

**Settled mid-build:** Sub-agent offer made with the tasks; user answered only "Aprovado" (2026-11-29) - executing inline, no batch workers.
**Dispatched:** Verifier round 1 over `HEAD` f0c80e4 (diff db949fe..f0c80e4) - returned FAIL with 7 findings, 1/3 mutations killed; all fixed in one pass (1a945e9..82cebfd); round 2 = `check_proofs.py --mutations` at 82cebfd: 51 pass, 3/3 killed. No screens sub-agent (no capture binds).
**Walked:** 2026-11-29, dev app from this worktree (`IAIDE_USER_DATA=/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/4d8e4f48-ee1a-4a93-89d8-74ca393c3c23/scratchpad/walk/ud npx electron-vite dev --remoteDebuggingPort 9355`), Mac driven over CDP and the phone played by headless Chromium at 390×844 with an iPhone user agent (`ignore_https_errors`: the headless browser does not hold the CA), scripts and pictures in `/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/4d8e4f48-ee1a-4a93-89d8-74ca393c3c23/scratchpad/walk/` (`mac1.py`, `phone1.py`, `phone2.py`, `both.py`, `shots/`). Profile: one project "demo" (`/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/4d8e4f48-ee1a-4a93-89d8-74ca393c3c23/scratchpad/walk/demo`, a one-commit git repo). Sidebar "Aparelhos" → modal "Acesso remoto desligado" + "Abrir Preferências" (`mac-1-modal-off.png`, C9/C10) → Preferências → "Permitir iPhone e iPad pareados na rede" → ports 47100/47101 listen; modal shows address selector (4 IPv4, en0 first), QR "1. Instalar certificado" `http://192.168.1.100:47101/`, QR "2. Parear", fingerprint (`mac-3-modal-on.png`). App restarted with the preference on → both ports listen at start (T13). Phone: `http://127.0.0.1:47101/` setup page with "Baixar certificado" (`phone-0-setup.png`); pair link → "Chats no Mac" with "Nenhum chat aberto no Mac." (`phone-1-list-empty.png`); the same link from a second browser → "QR expirado. Escaneie o QR de novo no iaIDE." (`phone-2-reused.png`). "Novo chat" → demo → Principal → chat opens on Conversa with tabs Conversa/Terminal (C28, `phone-4-chat-conversa.png`); the Mac got the tab in its sidebar. Terminal tab shows Claude's trust prompt reflowed to 390 px with colors (`phone-5-terminal-start.png`); ↓ + Enter from the quick keys trusted the folder; "Responda apenas: ok" sent from the input bar → Conversa showed the prompt and "ok" ~3 s later (`phone-8-conversa.png`), Terminal showed the answer (`phone-9-terminal-answer.png`). No horizontal page scroll and no inner horizontal scroller at 375, 390, 820, 1366 px on list, Conversa and Terminal (C43). Modal lists "iPhone · Conectado agora · Revogar". Turning access off → phone "Desconectado — reconectando…" (`phone-11-reconnecting.png`), on → strip gone. Port 47100 held by another process → toggle stays off, "Porta 47100 em uso" (`mac-6-port-busy.png`); freed and toggled on → the phone reconnected by itself. `remote:revoke` (the native confirm cannot be driven over CDP; its text is C22's unit test) → phone "Aparelho não pareado. Escaneie o QR em Aparelhos no iaIDE." (`phone-12-unpaired.png`). Found and fixed during the walk: dev server served the desktop html for `/remote.html` (RA-48, e9865f5) and StrictMode opened two sockets per page (10e2bff). Not walked: "Retomar" screen (its rules are RA-44 tests), Esc interrupting a running turn, a real iPhone installing the profile.

---

## Phase Execution Map

```
Phase 1 → Phase 2 → Phase 3 → Phase 4 → Phase 5

Phase 1:  T1 → T2 → T3
Phase 2:  T4 → T5 → T6 → T7 → T8
Phase 3:  T9 → T10 → T11 → T12
Phase 4:  T13 → T14 → T15
Phase 5:  T16 → T17 → T18 → T19 → T20
```

Batches (~7 tasks, whole phases): A = Phases 1-2 (T1-T8), B = Phases 3-4 (T9-T15), C = Phase 5 (T16-T20).
