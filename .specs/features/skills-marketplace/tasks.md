# Skills Marketplace Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: `.specs/features/skills-marketplace/design.md`
**Status**: Done
**Approved**: 2026-11-04 - user: "Aprovo" (and "Sub-agentes por lote (Recommended)")
**Mutations**: 3
**Build**: `npm run typecheck`; `npm run build`

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec. Guidelines found: none - strong defaults applied. Samples: `tests/env-service.test.ts` (service against a temp dir with injected fakes), `tests/music.test.ts`, `tests/backgrounds-service.test.ts`, `vitest.config.mts` (node env, `tests/**/*.test.ts`). Lesson L-001 applied: every display rule lives in `src/shared/skillsMarket.ts`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Shared domain logic (`src/shared/skillsMarket.ts`, `src/shared/preferences.ts`) | unit | All branches; 1:1 to spec ACs; every listed edge case | `tests/skills-market.test.ts` | `npx vitest run` |
| Main services (`src/main/services/{skillInstaller,skillsMarket,pluginCli,claudeConfig,skillsService}.ts`) | unit (temp dir + injected fetch/run/trash fakes) | Happy + every edge case + error path; no real network or CLI | `tests/<service>.test.ts` | `npx vitest run` |
| IPC contract (`src/shared/types.ts`) | none | build gate only | - | `npm run typecheck` |
| IPC wiring (`src/main/index.ts`) and React (`src/renderer/src/**`) | none | build gate + walk (no DOM test setup in repo) | - | `npm run typecheck` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | After tasks with unit tests only | `npm test` |
| Full | After tasks with e2e/integration tests | `npm test` |
| Build | After phase completion or no-test tasks | `npm run typecheck && npm test && npm run build` |

---

## Execution Plan

### Phase 1: Shared rules

```
T1 → T2 → T3 → T4
```

### Phase 2: Main services

```
T5 → T6 → T7 → T8
```

### Phase 3: IPC

```
T9 → T10
```

### Phase 4: Screens

```
T11 → T12 → T13
```

---

## Task Breakdown

### T1: Types, validators and messages

**What**: Create `src/shared/skillsMarket.ts` with `MarketSource`, `MarketItem`, `SkillSourceMeta`, `InstallScope`, `MARKET_TABS`, `SKILL_LIMITS`, `SKM_ERR`/`SKM_MSG` (exact spec texts), `isSkillName`, `isSafeRelPath`, `isRepoSlug`, `isCliId`, `checkLimits`, `frontmatterField`.
**Where**: `src/shared/skillsMarket.ts`
**Depends on**: None
**Reuses**: frontmatter parsing from `src/main/services/claudeConfig.ts:39`
**Requirement**: SKM-01, SKM-08

**Done when**:

- [x] Validators reject every bad input listed in spec Edge Cases
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T2: Source parsers

**What**: Add `parseTechLeads`, `parseSkillsSh` (installs desc), `parseGithubTree`, `parsePluginsAvailable`, `parsePluginsInstalled`, `parseCliResult`, `techLeadsHash` (sorted path + bytes sha256 via injected hasher-free algorithm over `Uint8Array`).
**Where**: `src/shared/skillsMarket.ts` (modify)
**Depends on**: T1
**Reuses**: fixtures captured from the live sources on 2026-11-04 (trimmed)
**Requirement**: SKM-01, SKM-04, SKM-08

**Done when**:

- [x] Each parser covered with a real-shaped fixture and a malformed one
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T3: Display rules

**What**: Add `filterItems`, `categoriesOf`, `skillsShPrompt`, `installTargets`, `installedLabel`, `pluginInstalledLabel`, `installAction`, `groupSkills`, `skillActions`, `updateAvailable`, `skillBadge`, `addRepo`, `removeRepo`.
**Where**: `src/shared/skillsMarket.ts` (modify)
**Depends on**: T2
**Reuses**: none
**Requirement**: SKM-01, SKM-02, SKM-03, SKM-05, SKM-06, SKM-07

**Done when**:

- [x] One test per AC listed in Checks for these functions
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T4: Preference `skillRepos`

**What**: Add `skillRepos: string[]` (default `['anthropics/skills']`) to `Preferences` (field declared in `src/shared/types.ts`) and clamp it in `withDefaults` (only valid slugs, deduped).
**Where**: `src/shared/preferences.ts` (modify)
**Depends on**: T3
**Reuses**: `isRepoSlug` from T1
**Requirement**: SKM-07

**Done when**:

- [x] Stored prefs without the field get the default; invalid entries dropped
- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: unit
**Gate**: build

---

### T5: claudeConfig uses shared frontmatter and names the plugin

**What**: `frontmatterDescription` calls `frontmatterField`; `SkillInfo` gains `plugin?: string` for plugin skills; first tests for skills listing.
**Where**: `src/main/services/claudeConfig.ts` (modify)
**Depends on**: None (runs after Phase 1)
**Reuses**: `frontmatterField` (T1)
**Requirement**: SKM-03

**Done when**:

- [x] `tests/claude-config.test.ts` covers global, project and enabled-plugin skills against a temp `claudeHome`
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T6: SkillInstaller

**What**: `SkillInstaller` with `skillsDirFor`, `install` (validate → temp sibling → files + `.iaide-source.json` → atomic rename; `replace` trashes the old folder first), `remove`, `readSkillMd`, `installedNames`, `sourceMeta`.
**Where**: `src/main/services/skillInstaller.ts`
**Depends on**: T5
**Reuses**: temp + rename pattern of `src/main/services/envFiles.ts`
**Requirement**: SKM-02, SKM-03, SKM-05, SKM-06, SKM-08

**Done when**:

- [x] `tests/skill-installer.test.ts` covers every installer check below with fake `download`/`trash`
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T7: MarketCatalog

**What**: `MarketCatalog` with `list(source, opts)`, `skillMd(item)`, `resolve(item)`, `remoteVersion(meta)`; KV cache 1 h; 20 s timeout; GitHub token header when given; error messages from `SKM_ERR`.
**Where**: `src/main/services/skillsMarket.ts`
**Depends on**: T6
**Reuses**: parsers (T2); `pricing:update` fetch pattern
**Requirement**: SKM-01, SKM-05, SKM-07, SKM-08

**Done when**:

- [x] `tests/skills-market-service.test.ts` drives it with a fake fetch and an in-memory cache
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T8: PluginCli

**What**: `PluginCli` with `available`, `installed`, `install` (+ confirm flow with `--accept-command`), `update`, `uninstall`, `addMarketplace`; args validated and single-quoted.
**Where**: `src/main/services/pluginCli.ts`
**Depends on**: T7
**Reuses**: `parseCliResult`, `isCliId` (T1/T2); `loginShell` shape
**Requirement**: SKM-04, SKM-08

**Done when**:

- [x] `tests/plugin-cli.test.ts` asserts exact argv and cwd with a fake `run`
- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: unit
**Gate**: build

---

### T9: IPC contract

**What**: Channels `market:list`, `market:skillMd`, `market:install`, `market:status`, `plugins:install`, `plugins:update`, `plugins:uninstall`, `plugins:addMarketplace`, `skills:list`, `skills:read`, `skills:remove`, `skills:updates`, `skills:update`; event `skills:changed`.
**Where**: `src/shared/types.ts` (modify)
**Depends on**: None (runs after Phase 2)
**Reuses**: `IpcApi`/`IpcEvents` pattern
**Requirement**: SKM-01, SKM-02, SKM-03, SKM-04, SKM-05

**Done when**:

- [x] Gate check passes: `npm run typecheck`

**Tests**: none
**Gate**: build

---

### T10: IPC handlers

**What**: Wire the services in `src/main/index.ts`: `projectId → repoPath`, `claudeHome/skills`, `net.fetch`, KV cache, `gh auth token`, `shell.trashItem`, `dialog:confirm` for remove/reinstall/uninstall/declared command, push `skills:changed`.
**Where**: `src/main/index.ts` (modify)
**Depends on**: T9
**Reuses**: `loginShell`, `kvGet/kvSet`, `projects.get`
**Requirement**: SKM-02, SKM-03, SKM-04, SKM-05, SKM-06, SKM-08

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: none
**Gate**: build

---

### T11: Navigation

**What**: `View` `{kind:'marketplace', projectId?}`, `InspectorTab` `'skills'`; "Marketplace" `NavItem` in the sidebar; the view is routed in the app shell and reached from a sidebar nav item (one line each).
**Where**: `src/renderer/src/store.ts` (modify)
**Depends on**: None (runs after Phase 3)
**Reuses**: `NavItem`, view switch
**Requirement**: SKM-01

**Done when**:

- [x] Gate check passes: `npm run typecheck`

**Tests**: none
**Gate**: build

---

### T12: MarketplaceView

**What**: Tabs in `MARKET_TABS` order, search, category filter, list with badges, SKILL.md preview, install target (Global / Projeto ▾), Instalar/Reinstalar/Atualizar/Desinstalar, add repo / add marketplace, errors with "Tentar de novo".
**Where**: `src/renderer/src/features/marketplace/MarketplaceView.tsx`
**Depends on**: T11
**Reuses**: `Tabs`, `Button`, `Dialog`, `ErrorNote`, `Empty`, `useQuery`, `useEvent`
**Requirement**: SKM-01, SKM-02, SKM-04, SKM-06, SKM-07

**Done when**:

- [x] Walk: Independent Tests of P1 (install) and P2 (plugins) pass in the built app
- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: none
**Gate**: build

---

### T13: SkillsPanel

**What**: Inspector tab "Skills": groups, search, SKILL.md viewer, Remover, Atualizar, "Buscar no Marketplace"; refresh on `skills:changed`; one tab entry added to the worktree Inspector.
**Where**: `src/renderer/src/features/skills/SkillsPanel.tsx`
**Depends on**: T12
**Reuses**: `groupSkills`, `skillActions`, `skillBadge`
**Requirement**: SKM-03, SKM-05

**Done when**:

- [x] Walk: Independent Tests of P1 (skills do projeto) and P2 (atualizar) pass in the built app
- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: none
**Gate**: build

---

## Checks

**C1** - Marketplace tabs are "Plugins Claude", "Tech Leads", "skills.sh", "GitHub" in that order (SKM-01, AC 1)
Proof: `npx vitest run tests/skills-market.test.ts -t "market tabs in order"`

**C2** - Tech Leads registry yields name, description and category per skill (SKM-01, AC 2)
Proof: `npx vitest run tests/skills-market.test.ts -t "techleads registry parses name description category"`

**C3** - Search matches name or description ignoring case and accents (SKM-01, AC 3)
Proof: `npx vitest run tests/skills-market.test.ts -t "filter ignores case and accents"`

**C4** - Category filter keeps only that category (SKM-01, AC 4)
Proof: `npx vitest run tests/skills-market.test.ts -t "filter by category"`

**C5** - skills.sh results carry name, source repo, installs, sorted by installs desc (SKM-01, AC 5)
Proof: `npx vitest run tests/skills-market.test.ts -t "skills.sh results sorted by installs"`

**C6** - skills.sh with fewer than 2 characters shows "Digite ao menos 2 caracteres para buscar" (SKM-01, AC 6)
Proof: `npx vitest run tests/skills-market.test.ts -t "skills.sh asks for 2 characters"`

**C7** - GitHub tree lists each folder holding SKILL.md, with the frontmatter description (SKM-01, AC 7)
Proof: `npx vitest run tests/skills-market-service.test.ts -t "github lists folders with SKILL.md and descriptions"`

**C8** - Opening an item fetches the remote SKILL.md text (SKM-01, AC 8)
Proof: `npx vitest run tests/skills-market-service.test.ts -t "skillMd fetches the remote SKILL.md"`

**C9** - Install targets are "Global" plus every registered project (SKM-02, AC 9)
Proof: `npx vitest run tests/skills-market.test.ts -t "install targets list global and every project"`

**C10** - With a worktree open, the target defaults to that worktree's project (SKM-02, AC 10)
Proof: `npx vitest run tests/skills-market.test.ts -t "install target preselects the open project"`

**C11** - Global installs every remote file into `<claudeHome>/skills/<name>/` (SKM-02, AC 11)
Proof: `npx vitest run tests/skill-installer.test.ts -t "global install writes every file"`

**C12** - Project installs into `<repoPath>/.claude/skills/<name>/` (SKM-02, AC 12)
Proof: `npx vitest run tests/skill-installer.test.ts -t "project scope resolves to repoPath"`

**C13** - After install the item shows "Instalada" with the destination and "Disponível nas próximas sessões do Claude" (SKM-02, AC 13)
Proof: walk - instalar skill Tech Leads em "Projeto": item mostra "Instalada (<projeto>)" e a mensagem

**C14** - `.iaide-source.json` holds source, item id, repo, path and version (SKM-02, AC 14)
Proof: `npx vitest run tests/skill-installer.test.ts -t "writes iaide-source.json"`

**C15** - While installing, that item's button is disabled and reads "Instalando…" (SKM-02, AC 15)
Proof: walk - clicar Instalar numa skill: botão desativado com "Instalando…" até terminar

**C16** - An item counts as installed only when the folder exists with SKILL.md (SKM-02, AC 16)
Proof: `npx vitest run tests/skill-installer.test.ts -t "installedNames needs SKILL.md"`

**C17** - Skills tab groups are Projeto, Global, Plugins in that order, with counts (SKM-03, AC 1)
Proof: `npx vitest run tests/skills-market.test.ts -t "skill groups in order with counts"`

**C18** - Skills within a group are sorted by name (SKM-03, AC 2)
Proof: `npx vitest run tests/skills-market.test.ts -t "skills sorted by name"`

**C19** - Search filters skills and the counts follow (SKM-03, AC 3)
Proof: `npx vitest run tests/skills-market.test.ts -t "group counts follow the search"`

**C20** - Clicking a skill shows its SKILL.md text (SKM-03, AC 4)
Proof: `npx vitest run tests/skill-installer.test.ts -t "readSkillMd returns the file text"`

**C21** - Remove asks "Mover <nome> para a Lixeira?" (SKM-03, AC 5)
Proof: `npx vitest run tests/skills-market.test.ts -t "remove confirmation text"`

**C22** - Confirmed removal sends the folder to the Trash (SKM-03, AC 6)
Proof: `npx vitest run tests/skill-installer.test.ts -t "remove sends the folder to the trash"`

**C23** - Plugin skills offer no "Remover" and read "Parte do plugin <plugin>" (SKM-03, AC 7)
Proof: `npx vitest run tests/skills-market.test.ts -t "plugin skills cannot be removed"`

**C24** - An empty group reads "Nenhuma skill" (SKM-03, AC 8)
Proof: `npx vitest run tests/skills-market.test.ts -t "empty group reads Nenhuma skill"`

**C25** - "Buscar no Marketplace" opens the Marketplace with the worktree's project as target (SKM-03, AC 9)
Proof: walk - aba Skills › "Buscar no Marketplace": view Marketplace com o projeto pré-selecionado

**C26** - Skills tab refreshes after install or remove without reload (SKM-03, AC 10)
Proof: walk - com a aba Skills aberta, instalar pelo Marketplace e remover pela aba: a lista muda sem recarregar

**C27** - Plugins tab lists what `claude plugin list --available --json` returns: name, description, marketplace, installs (SKM-04, AC 1)
Proof: `npx vitest run tests/skills-market.test.ts -t "plugins available parse"`

**C28** - Global plugin install runs `claude plugin install <id> --scope user --json` (SKM-04, AC 2)
Proof: `npx vitest run tests/plugin-cli.test.ts -t "install global uses scope user"`

**C29** - Project plugin install runs `--scope project` with cwd = repoPath (SKM-04, AC 3)
Proof: `npx vitest run tests/plugin-cli.test.ts -t "install project runs in repoPath"`

**C30** - A declared command is shown and only accepted with `--accept-command <sha256>` after confirm (SKM-04, AC 4)
Proof: `npx vitest run tests/plugin-cli.test.ts -t "declared command needs confirmation"`

**C31** - Cancelling the declared command installs nothing (SKM-04, AC 5)
Proof: `npx vitest run tests/plugin-cli.test.ts -t "cancelling the declared command installs nothing"`

**C32** - Installed plugins read "Instalado (<escopo>)", project matched by real path (SKM-04, AC 6)
Proof: `npx vitest run tests/skills-market.test.ts -t "installed plugin label"`

**C33** - Update runs `claude plugin update <id> --scope <escopo>` and returns its message (SKM-04, AC 7)
Proof: `npx vitest run tests/plugin-cli.test.ts -t "update runs with scope"`

**C34** - Uninstall runs `claude plugin uninstall <id> --scope <escopo>` (SKM-04, AC 8)
Proof: `npx vitest run tests/plugin-cli.test.ts -t "uninstall runs with scope"`

**C35** - Adding a marketplace runs `claude plugin marketplace add <fonte>` (SKM-04, AC 9)
Proof: `npx vitest run tests/plugin-cli.test.ts -t "marketplace add"`

**C36** - A failed CLI outcome surfaces the CLI message (SKM-04, AC 10)
Proof: `npx vitest run tests/plugin-cli.test.ts -t "failed outcome surfaces the message"`

**C37** - Update check compares stored and remote version (SKM-05, AC 1)
Proof: `npx vitest run tests/skills-market.test.ts -t "updateAvailable compares versions"`

**C38** - A newer remote version shows "Atualização disponível" and "Atualizar" (SKM-05, AC 2)
Proof: `npx vitest run tests/skills-market.test.ts -t "newer remote shows Atualização disponível"`

**C39** - Update trashes the old folder and writes the new one with fresh meta (SKM-05, AC 3)
Proof: `npx vitest run tests/skill-installer.test.ts -t "update replaces folder and meta"`

**C40** - A failed remote check shows no badge (SKM-05, AC 4)
Proof: `npx vitest run tests/skills-market.test.ts -t "unknown remote version shows no badge"`

**C41** - Skills without `.iaide-source.json` are never checked (SKM-05, AC 5)
Proof: `npx vitest run tests/skills-market-service.test.ts -t "skills without source meta are not checked"`

**C42** - Installed target turns the button into "Reinstalar" with "Substituir <nome> em <destino>? A versão atual vai para a Lixeira." (SKM-06, AC 1)
Proof: `npx vitest run tests/skills-market.test.ts -t "reinstall action and prompt"`

**C43** - Confirmed reinstall trashes the existing folder and writes the new one (SKM-06, AC 2)
Proof: `npx vitest run tests/skill-installer.test.ts -t "reinstall trashes the existing folder"`

**C44** - Without replace, an existing folder is left untouched (SKM-06, AC 3)
Proof: `npx vitest run tests/skill-installer.test.ts -t "existing folder untouched without replace"`

**C45** - Adding `owner/repo` stores it in the repo list (SKM-07, AC 1)
Proof: `npx vitest run tests/skills-market.test.ts -t "addRepo stores the slug"`

**C46** - Text that is not `owner/repo` is refused with "Use o formato owner/repo" (SKM-07, AC 2)
Proof: `npx vitest run tests/skills-market.test.ts -t "addRepo refuses bad format"`

**C47** - A repo with no SKILL.md reports "Nenhuma skill encontrada em <owner/repo>" (SKM-07, AC 3)
Proof: `npx vitest run tests/skills-market-service.test.ts -t "repo without skills reports none found"`

**C48** - Removing a repo drops it from the list only (SKM-07, AC 4)
Proof: `npx vitest run tests/skills-market.test.ts -t "removeRepo drops the slug"`

**C49** - A failing source reports "Não foi possível carregar <fonte>: <motivo>" (SKM-08)
Proof: `npx vitest run tests/skills-market-service.test.ts -t "failed source message"`

**C50** - GitHub 403/429 reports the rate-limit message (SKM-08)
Proof: `npx vitest run tests/skills-market-service.test.ts -t "github rate limit message"`

**C51** - A download over 20 s aborts with "Tempo esgotado ao baixar <arquivo>" (SKM-08)
Proof: `npx vitest run tests/skill-installer.test.ts -t "download timeout message"`

**C52** - A folder without SKILL.md is refused with "A pasta não contém SKILL.md" (SKM-08)
Proof: `npx vitest run tests/skill-installer.test.ts -t "refuses folder without SKILL.md"`

**C53** - A bad skill name is refused with "Nome de skill inválido" (SKM-08)
Proof: `npx vitest run tests/skill-installer.test.ts -t "refuses invalid skill name"`

**C54** - An absolute path or `..` refuses the whole skill with "Caminho inseguro na skill" (SKM-08)
Proof: `npx vitest run tests/skill-installer.test.ts -t "refuses unsafe paths"`

**C55** - Over 200 files, 1 MB per file or 5 MB total is refused with "Skill grande demais" (SKM-08)
Proof: `npx vitest run tests/skill-installer.test.ts -t "refuses skills over the limits"`

**C56** - A Tech Leads hash mismatch is refused with "Conteúdo não confere com o registry" (SKM-08)
Proof: `npx vitest run tests/skill-installer.test.ts -t "refuses techleads hash mismatch"`

**C57** - Any failure leaves the destination exactly as before (SKM-08)
Proof: `npx vitest run tests/skill-installer.test.ts -t "failure leaves destination intact"`

**C58** - A missing project is refused with "Projeto não encontrado" (SKM-08)
Proof: `npx vitest run tests/skill-installer.test.ts -t "missing project refused"`

**C59** - A cache under 1 h skips the network; "Recarregar" bypasses it (SKM-08)
Proof: `npx vitest run tests/skills-market-service.test.ts -t "cache serves for an hour unless forced"`

**C60** - Destinations resolve only from a project id or "global", never a renderer path (SKM-08)
Proof: `npx vitest run tests/skill-installer.test.ts -t "scope resolves only through project id"`

**C61** - Remove only touches folders directly under a `skills/` dir that hold SKILL.md (SKM-08)
Proof: `npx vitest run tests/skill-installer.test.ts -t "remove refuses outside skills"`

**C62** - Plugin and marketplace ids with shell characters are refused before running (SKM-08)
Proof: `npx vitest run tests/plugin-cli.test.ts -t "refuses ids with shell characters"`

**C63** - A missing `claude` binary reports "Claude Code CLI não encontrado" (SKM-08)
Proof: `npx vitest run tests/plugin-cli.test.ts -t "missing claude CLI message"`

**C64** - Tech Leads hash matches the registry algorithm (sorted path then bytes, sha256) (SKM-08)
Proof: `npx vitest run tests/skills-market.test.ts -t "techleads hash matches registry algorithm"`

**C65** - Skills tab shows global, project and plugin skills as `readClaudeConfig` finds them (SKM-03, AC 1)
Proof: `npx vitest run tests/claude-config.test.ts -t "lists global project and plugin skills"`

**C66** - `enabledPlugins` merge per plugin across user, project and local settings; an empty project map hides nothing (SKM-03, AC 11)
Proof: `npx vitest run tests/claude-config.test.ts -t "enabledPlugins merge per plugin"`

**C67** - `skills:*` accept only a registered worktree's path, refuse any other with "Worktree desconhecida" before touching the disk, and derive every dir from that record (SKM-09, AC 1)
Proof: `npx vitest run tests/skills-service.test.ts -t "unknown worktree refused before any fs work"`

**C68** - Cancelling "Substituir … ?" downloads nothing and leaves the folder byte-identical (SKM-09, AC 2)
Proof: `npx vitest run tests/skills-service.test.ts -t "cancelled replace leaves the folder and downloads nothing"`

**C69** - Install takes the item with the same id from main's catalog, ignoring the renderer's ref, name and source (SKM-09, AC 3)
Proof: `npx vitest run tests/skills-service.test.ts -t "install takes the item from main's catalog by id"`

**C70** - A Tech Leads skill with no registry `contentHash` is refused with "Conteúdo não confere com o registry" (SKM-09, AC 4)
Proof: `npx vitest run tests/skills-service.test.ts -t "techleads skill without contentHash is refused"`

**C71** - A symlinked `.claude`, skills dir or skill folder refuses install, replace and remove with "Link simbólico no caminho da skill" (SKM-09, AC 5)
Proof: `npx vitest run tests/skill-installer.test.ts -t "refuses symlinked skills dirs and skill folders"`

**C72** - A `.iaide-source.json` whose `repo` is not `owner/repo` is ignored and its version check makes no request (SKM-09, AC 6)
Proof: `npx vitest run tests/skills-service.test.ts -t "update check skips a repo that is not owner/repo"`

**C73** - GitHub tree sizes over the limits refuse with "Skill grande demais" before any download (SKM-09, AC 7)
Proof: `npx vitest run tests/skills-service.test.ts -t "github sizes refuse an oversized skill before any download"`

**C74** - A download stops reading past 1 MB (or refuses a larger Content-Length unread) with "Skill grande demais" (SKM-09, AC 8)
Proof: `npx vitest run tests/skill-installer.test.ts -t "bounded reader stops past 1 MB"`

**C75** - A GitHub 403 is the rate limit only with `x-ratelimit-remaining: 0` or "rate limit" in the body; otherwise "Não foi possível carregar <repo>: HTTP 403" (SKM-09, AC 9)
Proof: `npx vitest run tests/skills-market-service.test.ts -t "github 403 is the rate limit only when GitHub says so"`

**C76** - A missing `gh` token is read again on the next GitHub load, and "Recarregar" reads it again (SKM-09, AC 10)
Proof: `npx vitest run tests/skills-market-service.test.ts -t "gh token is read again until found and on Recarregar"`

---

## Handoff

**Settled mid-build:** 2026-11-04 plugin list = "Tudo que o CLI lista (Recommended)" → spec SKM-04 AC 1 reworded; execution = "Sub-agentes por lote (Recommended)"
**Dispatched:** batch 1 (Phases 1-2, T1-T8) at `HEAD` after `docs(skills): specify skills marketplace` - returned (ef95e86, 242 tests); batch 2 (Phases 3-4, T9-T13) at `ef95e86` - returned (7d2a9ec); Verifier at `HEAD` after `docs(skills): record proofs and verifier dispatch` (diff `0e9bd84..HEAD`); no screens sub-agent (no criterion cites a capture) - returned FAIL (8 findings, 2 mutations survived, b3d7472); fix pass c193a32..fe4f0c7; round 2 `check_proofs --mutations` at 8a89e2f: 78 pass, 3 killed
**Walked:** 2026-11-04, built app (`npm run build`, then `npx electron-vite preview --skipBuild`) with isolated state: `CLAUDE_CONFIG_DIR=/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/e303935b-4af5-4dcc-8c61-09acddf44fe9/scratchpad/walk/cfg` (official marketplace added with `claude plugin marketplace add anthropics/claude-plugins-official`), `IAIDE_USER_DATA=/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/e303935b-4af5-4dcc-8c61-09acddf44fe9/scratchpad/walk/profile`, test repo `/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/e303935b-4af5-4dcc-8c61-09acddf44fe9/scratchpad/walk/demo` (git init + 1 commit) added through `projects:add`. Driven by `IAIDE_DRIVER=/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/e303935b-4af5-4dcc-8c61-09acddf44fe9/scratchpad/walk/driver.js` (`WALK_PHASE=a|b|c`): clicks real buttons/tabs by aria-label or text, sets inputs/selects through the native value setter + input/change event, log in `/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/e303935b-4af5-4dcc-8c61-09acddf44fe9/scratchpad/walk/walk.log`. Native dialogs: the driver replaces `dialog.showMessageBox` in main and answers 0 (confirm) or 1 (cancel), logging the message. To capture "Instalando…" the driver delays `net.fetch` of skill files by 2.5 s.
- P1 install: sidebar "Marketplace" → tabs "Plugins Claude, Tech Leads, skills.sh, GitHub" → Tech Leads lists 94 skills with author and category (01); category "Development" filters (02); search "CODING-Guidelines" finds coding-guidelines (case ignored); click → SKILL.md preview (03); "Instalar em" = "Projeto: demo" → Instalar → button disabled "Instalando…" (04) → badge "Instalada (demo)" + "Disponível nas próximas sessões do Claude" (05); `demo/.claude/skills/coding-guidelines/` has SKILL.md and `.iaide-source.json` (source techleads, itemId, repo, path, version = contentHash). Global target → `cfg/skills/coding-guidelines/SKILL.md` exists, badge "Instalada (global)" (06). Opened from the non-main worktree "walk extra": target preselected "Projeto: demo", after install the note "aparece neste worktree depois do commit/merge" (30).
- P2 reinstall: same target shows "Reinstalar"; dialog "Substituir coding-guidelines em demo? A versão atual vai para a Lixeira."; cancel keeps the folder (same inode), confirm replaces it.
- skills.sh: "r" shows "Digite ao menos 2 caracteres para buscar" (07); "react" lists 50 results, installs descending 1.215.670, 916.901, … (08).
- P3 GitHub: chip anthropics/skills, skills with frontmatter descriptions (09); "not a repo" → "Use o formato owner/repo" (10).
- P2 plugins: list from the CLI with marketplace filter and installs (11); frontend-design@claude-plugins-official, target Projeto demo → Instalar (12, 13) → badge "Instalado (projeto)" + CLI message, `demo/.claude/settings.json` has `enabledPlugins["frontend-design@claude-plugins-official"]: true` (14) → Desinstalar → dialog "Desinstalar frontend-design@claude-plugins-official?" → `enabledPlugins: {}`, button back to Instalar (15).
- P1 skills tab: sidebar "main" of demo → Inspector "Skills" → Projeto 1, Global 1, Plugins 1 (frontend-design installed in cfg with `claude plugin install --scope user`), plugin skill shows "Parte do plugin frontend-design@claude-plugins-official" and no Remover (20, 26); search "zzz" → every group "Nenhuma skill" with count 0 (21); click → SKILL.md viewer with Voltar (22); "Buscar no Marketplace" → Marketplace with "Projeto: demo" (25); Remover → "Mover coding-guidelines para a Lixeira?" → folder gone from demo, Projeto 0 without reload (26).
- P2 update: `.iaide-source.json` version set to "old", tab reopened → "Atualização disponível" + Atualizar (23) → confirm → version back to the registry hash, badge gone (24).
Screenshots: `/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/e303935b-4af5-4dcc-8c61-09acddf44fe9/scratchpad/walk/shots/` (01-15, 20-26, 30). Left in place: demo has coding-guidelines in Projeto (from phase c), cfg has coding-guidelines global and frontend-design plugin, worktree "walk extra".
