# Project View Design

## Shape

```
Sidebar (ProjectRow) ──click──▶ store.view = {kind:'project', id}
                                   │
App.tsx ──────────────────────────▶ ProjectView(id)
                                   ├─ ProjectHeader  ── call('projects:readme', id) ─▶ main: readProjectReadme(repoPath)
                                   │    └─ ReadmeBlurb (readmeIntro → react-markdown, clamp 96px + "Ver mais")
                                   ├─ Toolbar: WorktreeChips · busca · status · grade/lista
                                   └─ ChatGrid (grid | list) ◀── projectChats() → filterChats() → chatGroups() → page
                                        └─ ChatTile / ChatRow (chatCardParts: EDGE, TONE, ChatAction, RenameInput)
WorktreeHeader ── nome do projeto ─▶ view = {kind:'project', id}
```

## Pure rules (`src/shared/projectView.ts`, L-001)

- `projectChats({sessions, open, live, seen, roots})` → `ProjectChat[]`: `ChatEntry` + `owner` (path da worktree dona via `ownerPath`), `branch`, `messageCount`, `active` (em andamento). Inclui sessões do índice, abas abertas (`Nova conversa`/`NEW_CHAT_AT`) e vivos do projeto sem índice (`IN_FLIGHT_TITLE`). `lastAt` = max(transcript, evento vivo).
- `filterChats(list, {owner, status, query})` - E lógico; `normalize()` tira acento (`NFD` + remove marcas) e caixa.
- `chatGroups(list, now)` → `[{key, label, chats}]` sem grupos vazios, cada um em `sortChats`.
- `pageOf(groups, limit)` → grupos cortados em `limit` chats no total + `rest`.
- `worktreeChips(rows, chats, live, seen)` → chips na ordem de `principalRows`, com `count` e `dot`.
- `projectStats(chats, worktrees)` → `{chats, worktrees, running, waiting}`.
- `projectSignals(live, seen, paths)` → `{pending, running}` para a placa.
- `activeProjectId(view, worktrees)` e `viewAfterRemoval(view, removedPaths, projectId)` / `viewAfterProjectRemoved`.

`src/shared/readme.ts`: `readmeIntro(md, name)` (limpeza PVR-03) e `README_NAMES`, `README_MAX`.

## Main

`src/main/services/readme.ts`: `readProjectReadme(root)`; `fs.readdirSync` + match case-insensitive na ordem de `README_NAMES`; `realpathSync` do arquivo deve ficar dentro de `realpathSync(root)`; lê até `README_MAX` bytes por `fs.openSync/readSync`. IPC `projects:readme(projectId)` resolve `repoPath` no main.

## Renderer

- `View` ganha `{kind:'project'; id}`. `App.tsx` roteia; `worktrees:changed` usa `viewAfterRemoval`; `projects` sem o id → overview.
- Preferência `projectLayout: 'grid' | 'list'` (default `grid`), lida por `normalizePreferences`.
- `features/project/` com `ProjectView.tsx`, `ProjectHeader.tsx`, `ReadmeBlurb.tsx`, `WorktreeChips.tsx`, `ChatGrid.tsx`.
- Visual: tokens existentes. Cabeçalho com faixa de 3px na cor da placa do projeto; README em `max-w-[72ch]` (leitura 65-75 caracteres); toolbar sticky com `bg-ground/90 backdrop-blur`; grade `repeat(auto-fill,minmax(240px,1fr))`, gap 8px; cards 6px de raio como hoje; lista com linhas de 36px e divisórias `line-soft`. Grupos com rótulo `font-cond` 11px maiúsculo `ink-faint` + contagem. Transições 150ms em cor/borda, nada de animar tamanho; `prefers-reduced-motion` já respeitado pelo `pulse-wait`.
- A11y: chips e segmentos são `button` com `aria-pressed`; grade/lista com `aria-label`; cards `role=button` + `tabIndex=0` + Enter; foco visível `focus`.
