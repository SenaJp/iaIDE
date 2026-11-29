# Project View Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: `.specs/features/project-view/design.md`
**Status**: Done
**Approved**: 2026-11-29 - user: "Aprovo spec e tasks"
**Mutations**: 3
**Build**: `npm run typecheck`; `npm run build`

---

## Test Coverage Matrix

> Samples: `tests/chat-cards.test.ts`, `tests/sidebar-collapse.test.ts`, `tests/env-service.test.ts`, `tests/menus.test.ts`, `vitest.config.mts`. Guidelines: confirmed lessons L-001/L-015 (rules the renderer shows live in `src/shared/` with unit tests), L-030 (a check the driver cannot walk is proven by a unit test), L-022 (IPC guards in injected services; `index.ts` has no tests).

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Shared rules (`src/shared/projectView.ts`, `readme.ts`, `preferences.ts`, `menus.ts`, `shortcuts.ts`, `sidebarCollapse.ts`) | unit | 1:1 to ACs; edge cases | `tests/project-view.test.ts`, `tests/readme.test.ts`, `tests/menus.test.ts`, `tests/shortcuts.test.ts`, `tests/sidebar-collapse.test.ts` | `npx vitest run` |
| Main service (`src/main/services/readme.ts`) | unit (real tmp dir) | every guard and failure path | `tests/readme-service.test.ts` | `npx vitest run` |
| IPC wiring (`src/main/index.ts`, `src/shared/types.ts`) | none | build gate + walk | - | `npm run typecheck` |
| React components (`src/renderer/**/*.tsx`, `store.ts`) | none | build gate + walk (no DOM test setup) | - | `npm run typecheck` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | Tasks with unit tests only | `npm test` |
| Build | Type changes, wiring or components | `npm run typecheck && npm test && npm run build` |

---

## Execution Plan

### Phase 1: Shared rules

```
T1 → T2 → T3 → T4 → T5 → T6
```

### Phase 2: Main service

```
T7 → T8
```

### Phase 3: Screens

```
T9 → T10 → T11 → T12 → T13 → T14 → T15
```

---

## Task Breakdown

### T1: Project chat list rules ✅

**What**: `projectChats`, `filterChats`, `chatGroups`, `pageOf`, `emptyState`, `DEFAULT_FILTERS` em `src/shared/projectView.ts`; `ChatEntry` de `chats.ts` reaproveitado.
**Where**: `src/shared/projectView.ts`
**Depends on**: None
**Reuses**: `ownerPath`, `inFlight`, `NEW_CHAT_AT`, `IN_FLIGHT_TITLE` (`src/shared/chats.ts`), `pendingOf`, `sortChats` (`src/shared/attention.ts`)
**Requirement**: PVC-01, PVC-02, PVC-07, PVF-03, PVF-06, PVF-07, PVF-08, PVF-10

**Done when**:

- [x] Testes de `tests/project-view.test.ts` para cada AC listado e os edge cases (worktree aninhada, aba sem transcript)
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(project-view): pure rules for the project chat list`

---

### T2: Chips, stats, signals and navigation rules ✅

**What**: `worktreeChips`, `projectStats`, `statsLine`, `projectSignals`, `projectHidden`, `activeProjectId`, `viewAfterRemoval`, `viewAfterProjectRemoved`.
**Where**: `src/shared/projectView.ts` (modify)
**Depends on**: T1
**Reuses**: `principalRows` (`src/shared/principalBranch.ts`), `filterHides` (`src/shared/chats.ts`), `pendingSummary`
**Requirement**: PSB-03, PSB-04, PSB-08, PVF-01, PVF-02, PVF-05, PVH-03, PVN-03, PVN-04

**Done when**:

- [x] Testes em `tests/project-view.test.ts` para cada AC listado
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(project-view): chips, stats and navigation rules`

---

### T3: README cleanup rule ✅

**What**: `readmeIntro(md, name)` e as constantes `README_NAMES`, `README_MAX`.
**Where**: `src/shared/readme.ts`
**Depends on**: T2
**Reuses**: -
**Requirement**: PVR-03, PVR-04

**Done when**:

- [x] Testes em `tests/readme.test.ts`
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(project-view): readme intro cleanup`

---

### T4: Layout preference ✅

**What**: `projectLayout: 'grid' | 'list'` em `Preferences` (default `grid`, normalização tolerante) e `withProjectLayout`.
**Where**: `src/shared/preferences.ts`
**Depends on**: T3
**Reuses**: `normalizePreferences`
**Requirement**: PVC-08

**Done when**:

- [x] Teste em `tests/project-view.test.ts`
- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: unit
**Gate**: build
**Commit**: `feat(project-view): global grid/list preference`

---

### T5: Project menu without collapse ✅

**What**: `projectMenu` sem "Recolher/Expandir" (e sem o parâmetro `expanded`).
**Where**: `src/shared/menus.ts`
**Depends on**: T4
**Reuses**: -
**Requirement**: PSB-06, PVH-02

**Done when**:

- [x] Teste em `tests/menus.test.ts`
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(project-view): project menu drops collapse`

---

### T6: Shortcuts and collapse rules ✅

**What**: adiciona `isFindKey` (⌘F / Ctrl+F). A remoção de `isCollapseAllKey` vai para T14, junto com a lateral que a usa.
**Where**: `src/shared/shortcuts.ts`
**Depends on**: T5
**Reuses**: `KeyLike`
**Requirement**: PSB-07, PVF-09

**Done when**:

- [x] Teste em `tests/shortcuts.test.ts`
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(project-view): find shortcut, drop collapse-all`

---

### T7: README reader service ✅

**What**: `readProjectReadme(root)` com ordem de nomes, teto de 256 KB e recusa de symlink para fora.
**Where**: `src/main/services/readme.ts`
**Depends on**: None (Phase 1 done)
**Reuses**: `README_NAMES`, `README_MAX` (T3); padrão de `envFiles.ts`
**Requirement**: PVR-01, PVR-04, PVR-05

**Done when**:

- [x] Testes em `tests/readme-service.test.ts` com tmp dir real
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(project-view): readme reader service`

---

### T8: README IPC ✅

**What**: canal `projects:readme(projectId)` no mapa de tipos e o handler que resolve `repoPath`.
**Where**: `src/main/index.ts`
**Depends on**: T7
**Reuses**: `handlers`, `projects.get`
**Requirement**: PVR-01

**Done when**:

- [x] `src/shared/types.ts` declara o canal
- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: none
**Gate**: build
**Commit**: `feat(project-view): projects:readme ipc`

---

### T9: View routing ✅

**What**: `View` ganha `{kind:'project'; id}`; `App.tsx` roteia para `ProjectView` (stub nesta task), usa `viewAfterRemoval` e `viewAfterProjectRemoved`.
**Where**: `src/renderer/src/App.tsx`
**Depends on**: None (Phase 2 done)
**Reuses**: T2 rules
**Requirement**: PSB-02, PVN-03, PVN-04

**Done when**:

- [x] `store.ts` com o novo `View`
- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: none
**Gate**: build
**Commit**: `feat(project-view): project view route`

---

### T10: Shared chat card parts ✅

**What**: `EDGE`, `TONE`, `ChatAction`, `RenameInput` e o hook `useChatActions` (pin, apagar, renomear, menu) extraídos de `ChatList.tsx`.
**Where**: `src/renderer/src/features/sessions/chatCardParts.tsx`
**Depends on**: T9
**Reuses**: `ChatList.tsx`, `sessionMenu.ts`
**Requirement**: PVC-06

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: none
**Gate**: build
**Commit**: `refactor(sessions): shared chat card parts`

---

### T11: Chat grid and list ✅

**What**: `ChatGrid` com grupos, card de grade (`ChatTile`), linha de lista (`ChatRow`) e "Mostrar mais".
**Where**: `src/renderer/src/features/project/ChatGrid.tsx`
**Depends on**: T10
**Reuses**: `chatCard`, `chatCardParts`, `ago`, `openChat`
**Requirement**: PVC-02, PVC-03, PVC-04, PVC-05, PVC-06, PVC-07

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: none
**Gate**: build
**Commit**: `feat(project-view): chat grid and list`

---

### T12: Header and README blurb ✅

**What**: `ProjectHeader` (nome, emoji, branch principal, caminho, ações, resumo) e `ReadmeBlurb` (markdown recolhido, "Ver mais/Ver menos", links externos, imagens como alt).
**Where**: `src/renderer/src/features/project/ProjectHeader.tsx`
**Depends on**: T11
**Reuses**: `react-markdown`, `.markdown`, `ExternalLink`, `projectMenu`, `NewDemandDialog`, `PrincipalBranchDialog`
**Requirement**: PVH-01, PVH-02, PVH-03, PVR-02, PVR-04, PVR-06

**Done when**:

- [x] `ReadmeBlurb.tsx` no mesmo diretório; ações do projeto (novo chat, fixar, menu) em `projectActions.ts`, compartilhadas com a lateral
- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: none
**Gate**: build
**Commit**: `feat(project-view): header with readme blurb`

---

### T13: Project view screen ✅

**What**: `ProjectView` com toolbar (chips, busca, status, grade/lista), estados vazio/carregando/erro, ⌘F/Esc e a lista; `WorktreeChips.tsx` com menu de worktree e checkout da principal.
**Where**: `src/renderer/src/features/project/ProjectView.tsx`
**Depends on**: T12
**Reuses**: T1/T2 rules, `useQuery` (`refreshOn: 'index'`), `worktreeMenu`, `RemoveDialog`, `checkoutConfirm`
**Requirement**: PVC-01, PVC-08, PVC-09, PVF-01, PVF-02, PVF-03, PVF-04, PVF-05, PVF-06, PVF-07, PVF-08, PVF-09, PVF-10

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: none
**Gate**: build
**Commit**: `feat(project-view): project view screen`

---

### T14: Sidebar with project rows only ✅

**What**: `ProjectRow` no lugar de `ProjectGroup`/`Strip`/`MissingPrincipalStrip`; sem "Recolher tudo" nem ⌘⇧E (`isCollapseAllKey`/`collapseAllShortcut` saem de `shortcuts.ts`, as regras de recolher projetos/chats e as prefs `collapsedProjects`/`collapsedChats` saem com seus testes; `sidebarCollapse.ts` fica só com as seções, AD-002); `ChatList.tsx` removido.
**Where**: `src/renderer/src/features/sidebar/Sidebar.tsx`
**Depends on**: T13
**Reuses**: `plateColors`, `projectSignals`, `projectHidden`, `activeProjectId`
**Requirement**: PSB-01, PSB-02, PSB-03, PSB-04, PSB-05, PSB-06, PSB-07, PSB-08

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: none
**Gate**: build
**Commit**: `feat(sidebar): project rows open the project view`

---

### T15: Worktree header breadcrumb ✅

**What**: nome do projeto como botão antes do título no `WorktreeHeader`; nota em `sidebar-chats/spec.md` (a spec `shortcuts` não está versionada no main; a nota sobre ⌘⌥↑/↓ fica para quem a retomar).
**Where**: `src/renderer/src/features/worktree/WorktreeView.tsx`
**Depends on**: T14
**Reuses**: `useStore.projects`
**Requirement**: PVN-01, PVN-02

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: none
**Gate**: build
**Commit**: `feat(worktree): header links back to its project`

---

## Checks

**C1** - A lateral mostra só placas de projeto, sem strips nem cards (PSB-01, AC 1)
Proof: walk - lateral com 3+ projetos mostra só placas; nenhuma linha de worktree ou card

**C2** - Clique na placa abre a Tela do Projeto daquele projeto (PSB-02, AC 2)
Proof: walk - clicar na placa iaIDE mostra o cabeçalho "iaIDE" na área principal

**C3** - O projeto ativo vem da tela do projeto ou da worktree aberta; nenhum nas outras telas (PSB-03, AC 3)
Proof: `npx vitest run tests/project-view.test.ts -t "active project from the view"`

**C4** - A placa conta pendentes (aguardando + novas) e, à parte, os rodando sem pendência (PSB-04, AC 4)
Proof: `npx vitest run tests/project-view.test.ts -t "project signals count pending and running"`

**C5** - "Novo chat" na placa abre chat na worktree principal (PSB-05, AC 5)
Proof: walk - hover na placa, clicar "+": abre aba Claude na worktree principal

**C6** - O menu do projeto não tem "Recolher/Expandir" e mantém os demais itens (PSB-06, AC 6)
Proof: `npx vitest run tests/menus.test.ts -t "project menu without collapse"`

**C7** - Sem botão "Recolher tudo" e ⌘⇧E não faz nada (PSB-07, AC 7)
Proof: walk - cabeçalho "Projetos" sem o botão; ⌘⇧E não muda a lateral

**C8** - Com o filtro "só em execução", projeto sem chat em voo some, salvo o ativo (PSB-08, AC 8)
Proof: `npx vitest run tests/project-view.test.ts -t "running-only hides idle projects but keeps the active one"`

**C9** - A lista junta índice, abas abertas e vivos sem índice de todas as worktrees (PVC-01, AC 1)
Proof: `npx vitest run tests/project-view.test.ts -t "project chats include index, open tabs and unindexed live chats"`

**C10** - Grupos: Em andamento, Hoje, Ontem, Últimos 7 dias, Anteriores; vazios omitidos; ordem `sortChats` (PVC-02, AC 2)
Proof: `npx vitest run tests/project-view.test.ts -t "groups in progress first then by calendar day"`

**C11** - Card de grade mostra borda de estado, título (3 linhas), status, branch, mensagens e tempo (PVC-03, AC 3)
Proof: walk - layout grade num projeto com chat rodando: card com borda run, "Rodando · …", branch, "N msgs", tempo

**C12** - Linha de lista mostra ponto, título em 1 linha, branch, status, mensagens e tempo (PVC-04, AC 4)
Proof: walk - layout lista: linhas de uma altura com esses campos

**C13** - Clique ou Enter no chat abre o chat (PVC-05, AC 5)
Proof: walk - clicar num card retoma o chat na worktree dele; Enter com foco faz o mesmo

**C14** - Fixar/apagar no hover, renomear com duplo clique, menu de contexto (PVC-06, AC 6)
Proof: walk - fixar um chat mostra o pin e o move para cima; duplo clique abre o campo de nome

**C15** - Mais de 60 chats: 60 mostrados e "Mostrar mais (N restantes)" soma 60 (PVC-07, AC 7)
Proof: `npx vitest run tests/project-view.test.ts -t "pages 60 chats and counts the rest"`

**C16** - `projectLayout` é `grid` por padrão e guarda `list` (PVC-08, AC 8)
Proof: `npx vitest run tests/project-view.test.ts -t "layout preference defaults to grid and keeps list"`

**C17** - Mudança de estado ou de índice atualiza a tela sem recarregar (PVC-09, AC 9)
Proof: walk - mandar prompt num chat: card vai para "Em andamento" com "Rodando"; ao terminar mostra "Nova resposta"

**C18** - Chips: "Todas" + uma por worktree na ordem de `principalRows`, com contagem (PVF-01, AC 1)
Proof: `npx vitest run tests/project-view.test.ts -t "chips follow principal order with counts"`

**C19** - Ponto do chip: wait > run > nenhum (PVF-02, AC 2)
Proof: `npx vitest run tests/project-view.test.ts -t "chip dot is wait over run over none"`

**C20** - Chip de worktree filtra pela worktree dona (aninhada conta só na interna) (PVF-03, AC 3)
Proof: `npx vitest run tests/project-view.test.ts -t "owner filter keeps only chats of that worktree"`

**C21** - Menu de contexto do chip executa as ações de worktree (PVF-04, AC 4)
Proof: walk - botão direito no chip de uma worktree: "Copiar branch" copia; "Novo shell" abre shell nela

**C22** - Principal sem pasta: chip esmaecido de checkout (PVF-05, AC 5)
Proof: `npx vitest run tests/project-view.test.ts -t "missing principal becomes a checkout chip"`

**C23** - Filtros Todos/Ativos/Aguardando/Fixados (PVF-06, AC 6)
Proof: `npx vitest run tests/project-view.test.ts -t "status filters"`

**C24** - Busca ignora caixa, acentos e espaços das pontas (PVF-07, AC 7)
Proof: `npx vitest run tests/project-view.test.ts -t "search ignores case, accents and edge spaces"`

**C25** - Chip, estado e busca combinam (PVF-08, AC 8)
Proof: `npx vitest run tests/project-view.test.ts -t "filters combine"`

**C26** - ⌘F (Ctrl+F fora do macOS) é a tecla de busca (PVF-09, AC 9)
Proof: `npx vitest run tests/shortcuts.test.ts -t "find key"`

**C27** - Esc no campo com texto apaga a busca (PVF-09, AC 9)
Proof: walk - digitar "frete", Esc: campo vazio e lista completa

**C28** - Filtros sem resultado: estado "Nenhum chat com esses filtros"; "Limpar filtros" volta ao padrão (PVF-10, AC 10)
Proof: `npx vitest run tests/project-view.test.ts -t "empty states and clearing filters"`

**C29** - Cabeçalho com emoji, nome, branch principal e caminho com ~ (PVH-01, AC 1)
Proof: walk - tela do iaIDE mostra nome, "main" e "~/sites/iaIDE"

**C30** - Botões Novo chat, Nova demanda e Mais ações (projectMenu sem recolher) (PVH-02, AC 2)
Proof: walk - "Nova demanda" abre o diálogo; "Mais ações" abre o menu do projeto

**C31** - Resumo "N chats · N worktrees" + rodando/aguardando quando > 0 (PVH-03, AC 3)
Proof: `npx vitest run tests/project-view.test.ts -t "stats line"`

**C32** - Lê README.md/README.markdown/README sem diferenciar caixa, nessa ordem (PVR-01, AC 4)
Proof: `npx vitest run tests/readme-service.test.ts -t "picks the readme by name order, any case"`

**C33** - README alto aparece cortado com "Ver mais"; vira "Ver menos" expandido (PVR-02, AC 5)
Proof: walk - README do iaIDE cortado com esmaecimento; "Ver mais" expande, "Ver menos" recolhe

**C34** - Limpeza: tira o `#` igual ao nome e linhas só de badges; imagem vira alt (PVR-03, AC 6)
Proof: `npx vitest run tests/readme.test.ts -t "drops the title matching the name and badge lines"`

**C35** - Sem README, vazio após limpeza ou erro de leitura: sem conteúdo (texto discreto) (PVR-04, AC 7)
Proof: `npx vitest run tests/readme-service.test.ts -t "missing or unreadable readme gives null"`

**C36** - Leitura para em 256 KB (PVR-05, AC 8)
Proof: `npx vitest run tests/readme-service.test.ts -t "caps the read at 256 KB"`

**C37** - Symlink para fora da raiz é recusado (PVR-05, AC 8)
Proof: `npx vitest run tests/readme-service.test.ts -t "refuses a symlink out of the root"`

**C38** - Link http(s) do README abre no navegador externo (PVR-06, AC 9)
Proof: walk - clicar num link do README abre o navegador, a janela do app não navega

**C39** - Cabeçalho da worktree mostra o nome do projeto como botão que volta para a tela (PVN-01, PVN-02)
Proof: walk - abrir chat pela tela, clicar no nome do projeto no cabeçalho: volta para a Tela do Projeto

**C40** - Worktree removida na tela → Tela do Projeto dela (PVN-03, AC 3)
Proof: `npx vitest run tests/project-view.test.ts -t "removed worktree goes to its project view"`

**C41** - Projeto removido na tela → Visão geral (PVN-04, AC 4)
Proof: `npx vitest run tests/project-view.test.ts -t "removed project goes to overview"`

## Handoff

**Walked:** 2026-11-29, dev app from this worktree (`npx electron-vite dev --remoteDebuggingPort 9360`) with `IAIDE_USER_DATA=/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/d4e08b03-b606-4c42-bf2b-b41bc5667819/scratchpad/iaide-data` (fresh profile; projects iaIDE, Logzz_2.0 and Coinzz added through `projects:add`; 230 real transcripts indexed), driven over CDP by `/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/d4e08b03-b606-4c42-bf2b-b41bc5667819/scratchpad/walk/cdp.mjs`; screenshots in `/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/d4e08b03-b606-4c42-bf2b-b41bc5667819/scratchpad/walk/`. Sidebar shows only three plates (C1); a click on "iaIDE" (here `setView`, same handler) opens its project view with the plate outlined in `focus` (C2, `1-project-grid.png`); header: name, `main`, `~/sites/iaIDE`, "10 chats · 5 worktrees" (C29); README without the repeated "# IAide", cut with a fade and "Ver mais"; "Ver mais" shows all and turns into "Ver menos" (C33, `2-readme-open.png`). Grid groups Hoje/Ontem/Últimos 7 dias with branch, message count and time (C11). Color "Azul" and emoji 🛠️ set: the header takes the plate gradient (`3-list.png`); "Exibir em lista" → one-line rows with branch, count and time (C12). Chip "feat/scheduled-tasks" + ⌘F focused the search + "  CONFIRMACAO " → only the two "Confirmação simples" of that worktree (C20, C24, C25, `4-filtered.png`). "Novo chat" in the header opened Claude in the root worktree; the worktree header reads "iaIDE / main" and a click on "iaIDE" goes back to the project view (C5 via header, C39, `5-worktree.png`), where the open tab is "Em andamento" as "Nova conversa · nova". Prompt "Responda apenas: ok" sent: the card moved to "Em andamento" with the run edge and "Rodando", the header added "1 rodando", the main chip got the run dot and the plate "• 1" (C17, C4, `7-running.png`). Eye filter on with nothing in flight → only the active iaIDE plate; on the overview no plate is active (C8, C3). Search "xyzzy" → "Nenhum chat com esses filtros"; "Limpar filtros" brings back the groups (C28). Layout "list" kept after quitting and relaunching the app (C16, `8-list-after-restart.png`). Coinzz and Logzz_2.0 open with their counts and README. Not driven: native menus (chip/plate "Mais ações", C21, C30) and the README link opening the system browser (C38) — CDP cannot click macOS menus, and the link would open the real browser. Walk fixes: card time pinned right and a single focus ring on the search (commit c3f654a). Verifier round (V6), same profile after the fixes: the "Projetos" header has only the eye, "+" and "Adicionar projeto" (no "Recolher tudo"), and ⌘⇧E leaves `collapsedSections` and the three plates as they were (C7). Hover "+" on the iaIDE plate opened Claude ("new") in `~/sites/iaIDE` with the worktree on screen (C5). Prompt "Responda apenas: ok" sent there and the project view reopened: the card read "Rodando", then "Nova resposta" when the turn stopped, with "1" on the plate (C17, `9-unread.png`). On "Processo em segundo plano" the hover "Fixar no topo" showed the pin and put it first in "Ontem"; "Desafixar" undid it; a double click opened "Nome da conversa" with the title and Esc closed it (C14). "frete" typed in the search, Esc → empty field and the four groups back (C27). A click on "Caso em execução aparentemente parado" resumed it ("resume") in the iaIDE worktree view; Enter on the focused "Processo em segundo plano" card resumed that one (C13). "Nova demanda" in the header opened "Nova demanda em iaIDE"; Esc closed it (C30, button part). READMEs of Logzz_2.0 and Coinzz render as text from their first paragraph (V5). Left to the user (UAT): the chip's right-click menu (C21), "Mais ações" (C30's menu) and a README link opening the system browser (C38) - native menus and the external browser cannot be driven over CDP. To reach the states: same profile folder, project iaIDE.

**Dispatched:** Verifier at HEAD dc06c7a (2026-11-29) - returned, FAIL with V1-V7; no screens sub-agent (no criterion cites a capture)
