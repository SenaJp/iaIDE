# Remote Access Design

**Spec**: `.specs/features/remote-access/spec.md`
**Context**: `.specs/features/remote-access/context.md`
**Status**: Draft

---

## Architecture Overview

Approach chosen in planning (approved with the plan, 2026-11-29): the Mac serves the phone client itself over HTTPS signed by an iaIDE CA the device trusts once. No relay, no app-level crypto: TLS is end to end between Safari and the Electron main process. Alternatives rejected with the user: HTTP + key in the QR (no secure context on iOS, open to an active attacker on the LAN) and a cloud relay (out of scope).

```mermaid
flowchart LR
  subgraph Mac[Electron main]
    PTY[PtyService] -->|data| HOLD[PtyHold → renderer]
    PTY -->|data| MIR[TermMirror @xterm/headless]
    BR[HookBridge live] --> HUB
    IDX[Transcript watcher index:changed] --> HUB
    MIR -->|patches| HUB[RemoteServer fan-out]
    HUB -->|handlers| H[IPC handlers map]
    CTRL[RemoteAccess controller] --> HUB
    CTRL --> CERT[RemoteCerts CA + leaf]
    CTRL --> SETUP[Setup HTTP :47101]
    DEV[DeviceStore sqlite] --- HUB
    TOK[PairingTokens memory] --- HUB
  end
  Phone[Safari iPhone/iPad] -- "HTTPS + WSS :47100 (cookie)" --> HUB
  Phone -- "HTTP :47101 (CA profile only)" --> SETUP
  Desktop[Renderer] -- IPC remote:* --> CTRL
```

Pairing:

```mermaid
sequenceDiagram
  participant U as User
  participant R as Renderer modal
  participant M as Main
  participant S as Safari
  U->>R: Aparelhos button
  R->>M: remote:status
  M-->>R: enabled, addresses, fingerprint, token(exp 5 min), devices
  U->>S: scan QR 1 http://ip:47101/ → install + trust CA (once)
  U->>S: scan QR 2 https://ip:47100/pair#t=TOKEN
  S->>M: POST /api/pair {token} (TLS)
  M->>M: consume token (single use, rate limit per IP)
  M-->>S: Set-Cookie iaide_device=<id>.<secret> HttpOnly Secure SameSite=Strict
  S->>M: WSS /ws (cookie, Origin)
  M-->>S: hello {ptys, live, projects}
```

### Where the rules run

Every rule the phone or the modal shows runs in `src/shared/remote.ts` / `src/shared/remoteTerm.ts` (pure, unit-tested, lesson L-001) or in an injected main service with tests. React components (`src/renderer/src/features/remote/*`, `src/renderer/remote/*`) only render what those functions return. `src/main/index.ts` has no tests: it only wires.

---

## Code Reuse Analysis

### Existing Components to Leverage

| Component | Location | How to Use |
| --------- | -------- | ---------- |
| IPC handlers map | `src/main/index.ts:478` | REST/WS routes call the same functions (`pty:list`, `pty:spawn`, `pty:write`, `live:list`, `sessions:list`, `sessions:timeline`, `projects:list`, `worktrees:list`) through an injected `RemoteApi` object built in `index.ts` |
| PTY output point | `src/main/index.ts:320` (`ptyOutput.push`) | Same callback also feeds `TermMirror.write` |
| `tasks:run` → `addTerminal` | `src/renderer/src/features/tasks/actions.ts:20`, `store.ts:108` (dedup) | New event `remote:opened {pty}` handled the same way, without changing `activePty` |
| `liveLabel`, `waitLabel` | `src/shared/waitReason.ts:111`, `:75` | Status text of each tab and the waiting strip on the phone (RA-25, RA-37) |
| `inside` / `ownerPath` | `src/shared/attention.ts:71`, `src/shared/chats.ts:18` | Map a PTY cwd to its project (RA-25) |
| `quickChatPath` | `src/shared/projects.ts:16` | Default worktree in "Novo chat" (RA-45) |
| `HookBridge` HTTP server + token pattern | `src/main/services/hookBridge.ts:158-173` | Same `node:http` style; tests start a real server like `tests/hook-bridge.test.ts` |
| DB migrations + `kv` | `src/main/db/index.ts:3-165` | New append-only migration `remote_devices`; CA material in `kv` (`remote.ca`) |
| `withDefaults` / `DEFAULT_PREFERENCES` | `src/shared/preferences.ts` | New `remoteAccess: boolean` (default `false`) |
| `Queries.timeline` + `TimelineItem` | `src/main/services/queries.ts:119`, `src/shared/types.ts:93` | Conversation tab (RA-29) |
| `react-markdown` | dependency | Assistant messages on the phone |
| Preferences screen | `src/renderer/src/features/settings/PreferencesView.tsx` | New "Acesso remoto" section |
| Sidebar header buttons | `src/renderer/src/features/sidebar/Sidebar.tsx:2` (lucide icons) | `Smartphone` button opens the modal |

### Integration Points

| System | Integration Method |
| ------ | ------------------ |
| PtyService | No change. Mirror fed from the existing data callback; sized from the `pty:resize` handler (renderer fits every tab on mount, remote-spawned tabs included) |
| Transcript watcher | `index:changed` payload forwarded to WS clients |
| HookBridge | `live:status` forwarded to WS clients |
| Preferences | `preferences:set` toggling `remoteAccess` calls `RemoteAccess.apply(prefs)` |
| Electron `safeStorage` | Injected `seal/unseal` into `RemoteCerts` |
| Build | `electron.vite.config.ts` renderer gets a second input `src/renderer/remote.html`; `RemoteServer` serves `out/renderer/remote.html` + `out/renderer/assets/*` (packaged) or proxies the Vite dev server (`ELECTRON_RENDERER_URL`) in `npm run dev` |

---

## Components

### `src/shared/remote.ts` (pure)

- **Purpose**: Every phone/modal rule that is not terminal rendering.
- **Interfaces**:
  - `QUICK_KEYS: {id, label, bytes}[]` and `keyBytes(id): string | null` - RA-36
  - `promptBytes(text): string` - `\x1b[200~` + text + `\x1b[201~` + `\r` - RA-34
  - `promptCheck(text): {ok, message}` - empty → not ok, no message; over `PROMPT_MAX = 20000` → "Prompt muito longo" - RA-35
  - `deviceName(userAgent, touch): 'iPhone' | 'iPad' | 'Aparelho'` - RA-15
  - `backoffMs(attempt): number` → 1000, 2000, 4000, 8000, 16000, 30000… - RA-40
  - `connReducer(state, event)`: states `connecting | online | reconnecting | unpaired`; `401` → `unpaired` and stops - RA-40..42
  - `groupTabs(ptys, projects, worktrees, live): {project, tabs: {ptyId, title, status: LiveLabel | null}[]}[]`; empty → `[]` with `EMPTY_TABS = 'Nenhum chat aberto no Mac.'` - RA-25, RA-27
  - `conversationItems(items: TimelineItem[]): ConvItem[]` - keeps user/assistant, tool_use → `"<tool>: <summary>"`, drops thinking/tool_result/system - RA-29
  - `recentToResume(sessions, openSessionIds, 20)` - RA-44
  - `setupUrl(ip)`, `pairUrl(ip, token)`, `modalView({enabled, error, addresses, chosen})` - RA-10..12
  - `lastSeenText(device, connected, now)` → "Conectado agora" | "Último acesso dd/mm HH:MM" - RA-21
  - `revokeConfirm(name)` → "Revogar <nome>? Ele precisará escanear o QR de novo." - RA-22
  - texts: `PAIR_EXPIRED`, `UNPAIRED`, `CHAT_CLOSED`, `RECONNECTING`, `PORT_BUSY(n)`

### `src/shared/remoteTerm.ts` (pure)

- **Purpose**: Terminal lines as data and their incremental transport.
- **Interfaces**:
  - `type Span = {text: string, fg?: Color, bg?: Color, b?: 1, i?: 1, u?: 1, d?: 1, inv?: 1}`; `type Color = number /* 0-255 */ | string /* #rrggbb */`
  - `diffLines(prev: Line[], next: Line[]): Patch` - `{drop, from, lines, total}`: `drop` lines removed at the top (scrollback trim), first changed index, changed tail - RA-32
  - `applyPatch(prev, patch): Line[]` - `applyPatch(a, diffLines(a, b))` equals `b`
  - `colorCss(c, ansi): string` - 0-15 from the Mac theme's `ansi`, then the xterm 256 cube and grays - RA-31

### `src/main/services/remote/mirror.ts`

- **Purpose**: A headless copy of every PTY's screen, reflowed into logical lines.
- **Interfaces**:
  - `class TermMirror(opts: {scrollback: 5000, throttleMs: 100, setTimer, clearTimer})`
  - `write(ptyId, data)`, `resize(ptyId, cols, rows)`, `drop(ptyId)`
  - `snapshot(ptyId): Line[]`
  - `subscribe(ptyId, cb: (patch) => void): () => void` - throttled patches only while subscribed
  - `reflow(buffer): Line[]` (exported) - joins `isWrapped` rows into one logical line, cells → spans by attribute run, trims trailing blanks - RA-31
- **Dependencies**: `@xterm/headless@6.0.0` (bundled devDependency, same version as `@xterm/xterm`).

### `src/main/services/remote/certs.ts`

- **Purpose**: CA once, leaf per address set, iOS profile.
- **Interfaces**:
  - `lanAddresses(ifaces: NodeJS.Dict<NetworkInterfaceInfo[]>): string[]` - IPv4, not internal, not `169.254/16`; default interface first - RA-05, RA-12
  - `class RemoteCerts({load, save, seal, unseal, now, hostname})`: `ca(): {certPem, fingerprint}` (creates once, 10 years, key sealed by `safeStorage`) - RA-07; `leaf(addresses): {keyPem, certPem}` (RSA 2048, SHA-256, 397 days, EKU serverAuth, SAN IPs + `<hostname>.local`, cached per address set) - RA-05, RA-06
  - `mobileconfig(caPem): string` - plist `com.apple.security.root`, payload "iaIDE Remote CA" - RA-13
- **Dependencies**: `node-forge@1.4.3` (bundled); RSA keys from `crypto.generateKeyPairSync` (fast, native), imported into forge for signing.

### `src/main/services/remote/devices.ts` and `tokens.ts`

- **Purpose**: Paired devices and pairing tokens.
- **Interfaces**:
  - `class DeviceStore(db, now)`: `add(name): {id, cookie}` (cookie `<id>.<secret>`, secret 32 bytes, stores `sha256(secret)` only) - RA-15, RA-18; `verify(cookie): Device | null` (timing-safe compare, updates `last_seen`) - RA-19, RA-24; `list()`; `revoke(id)` - RA-23
  - `class PairingTokens({now, random})` (`tokens.ts`): `current(): {token, expiresAt}` (rotates at 5 min) - RA-14; `consume(token, ip): 'ok' | 'invalid' | 'limited'` (single use; >5 invalid per IP per 60 s → `limited`) - RA-14, RA-16, RA-17
- **Data**: migration `CREATE TABLE remote_devices (id TEXT PRIMARY KEY, name TEXT NOT NULL, secret_hash TEXT NOT NULL, created_at INTEGER NOT NULL, last_seen INTEGER)`.

### `src/main/services/remote/server.ts`

- **Purpose**: The two listeners and every route.
- **Interfaces**:
  - `class RemoteServer({api: RemoteApi, devices, tokens, mirror, certs, staticFiles, log})`
  - `listen({httpsPort, httpPort, addresses}): Promise<void>` - rejects `{code:'EADDRINUSE', port}` - RA-02, RA-04; `close(): Promise<void>` (destroys sockets) - RA-03; `setLeaf(leaf)` → `https.Server.setSecureContext` - RA-06
  - `broadcast(event)` - `ptys`, `live`, `index`, `exit` - RA-26, RA-30, RA-39
  - `disconnect(deviceId)` - RA-23
- **Routes** (HTTPS, all JSON):
  - static: `GET /`, `/pair`, `/remote.html`, `/assets/*` - no cookie
  - `POST /api/pair {token}` → 200 + Set-Cookie | 403 | 429 - RA-15..17
  - `GET /api/state` → `{ptys, live, projects, worktrees}`; `GET /api/timeline/:sessionId`; `GET /api/recent`; `POST /api/open {cwd, mode, sessionId?}` - RA-25, RA-29, RA-44, RA-45
  - any other `/api/*` without a valid cookie → 401 - RA-19
- **WS** `/ws`: cookie (else close 4401), `Origin` equals `https://<Host>` (else 4403) - RA-19, RA-20. Client → server `{t:'watch', ptyId}`, `{t:'unwatch'}`, `{t:'prompt', ptyId, text}`, `{t:'key', ptyId, key}`; server → client `{t:'term', ptyId, lines}`, `{t:'patch', ptyId, patch}`, `{t:'ptys'|'live'|'index'|'exit', ...}`. Writes go straight to `api.write` in arrival order - RA-34, RA-36, RA-38. Never calls resize - RA-33.
- **Setup HTTP** (port 47101): `GET /` (fingerprint + steps + link), `GET /ca.mobileconfig` (`application/x-apple-aspen-config`), else 404 - RA-08, RA-13.
- **Dependencies**: `node:https`, `node:http`, `ws@8.23.0` (bundled).

### `src/main/services/remote/access.ts`

- **Purpose**: On/off state machine.
- **Interfaces**: `class RemoteAccess({server, certs, interfaces, setTimer, log})`: `apply(enabled): Promise<{enabled, error: string | null}>` (start → certs → listen; `EADDRINUSE` → `{enabled:false, error:'Porta <n> em uso'}`) - RA-01..04; checks `lanAddresses` every 30 s and swaps the leaf when the set changes - RA-06; `status()` for the modal.

### Desktop renderer

- `src/renderer/src/features/remote/DevicesModal.tsx` - renders `modalView`, QRs (`qrcode-generator@2.0.4` → inline SVG), fingerprint, device rows with `lastSeenText`, Revogar → `window.confirm(revokeConfirm(name))` → `remote:revoke`. Refreshes token on `expiresAt` - RA-09..14, RA-21..23.
- `Sidebar.tsx` - `Smartphone` button - RA-09.
- `PreferencesView.tsx` - "Acesso remoto" toggle + error line - RA-02, RA-04.
- `features/remote/actions.ts` - `remote:opened` → `addTerminal` without focus - RA-46.

### Phone client (`src/renderer/remote.html` → `src/renderer/remote/main.tsx`)

- Lives under the renderer root (`src/renderer/remote/`) so `npm run dev` serves it; added to `tsconfig.web.json`. No `window.iaide`. `src/renderer/remote/conn.ts` (fetch + WebSocket, driven by `connReducer`, `backoffMs`), `List.tsx`, `Chat.tsx` (tabs Conversa/Terminal), `Conversation.tsx`, `Terminal.tsx` (`applyPatch`, `colorCss`, `white-space: pre-wrap; overflow-wrap: anywhere`), `InputBar.tsx` (prompt + `QUICK_KEYS`), `Pair.tsx`, `Resume.tsx`, `NewChat.tsx`. Tailwind, mobile-first, `viewport-fit=cover`, `env(safe-area-inset-*)` - RA-43. iPadOS reports "Macintosh": client sends `navigator.maxTouchPoints > 1` with the pair request.

---

## Data Models

```typescript
interface RemoteDevice { id: string; name: string; createdAt: number; lastSeen: number | null; connected: boolean }
interface RemoteStatus {
  enabled: boolean; error: string | null
  addresses: string[]; httpsPort: 47100; httpPort: 47101
  fingerprint: string | null           // SHA-256 of the CA DER, "AB:CD:..."
  token: { value: string; expiresAt: number } | null
  devices: RemoteDevice[]
}
type Line = Span[]
interface Patch { drop: number; from: number; lines: Line[]; total: number }
```

New IPC: `remote:status () → RemoteStatus`, `remote:revoke (id) → void`; events `remote:changed`, `remote:opened {pty: PtyInfo}`. `Preferences.remoteAccess: boolean`.

---

## Risks & Concerns

| Concern | Mitigation |
| ------- | ---------- |
| CA profile downloaded over plain HTTP could be swapped by an active attacker | Fingerprint shown on the Mac modal and on the setup page (RA-11, RA-13); iOS shows it under the profile details |
| Static assets served without cookie expose the desktop bundle too (shared `assets/`) | Bundle is the MIT app code, no secrets; `/api` and `/ws` hold all data |
| Cookie theft = full PTY control | `HttpOnly; Secure; SameSite=Strict`, Origin check on WS, revoke closes sockets at once |
| Mirror parses all PTY output even with remote access off | `@xterm/headless` parse is cheap; needed so a chat opened on the phone has its history. 5000-line cap per PTY |
| `src/main/index.ts` has no tests | Only wiring there; every guard lives in an injected service with tests (lesson L-022 noted in scheduled-tasks) |
| RSA 2048 generation is slow in pure JS | `crypto.generateKeyPairSync` (native), forge only signs |
| macOS firewall prompt (unsigned app) | Documented in Assumptions; out of our control |
| iPadOS UA looks like a Mac | `maxTouchPoints` sent at pair time |
| Dev mode (`npm run dev`) has no `out/renderer` | Static handler proxies `ELECTRON_RENDERER_URL` |
