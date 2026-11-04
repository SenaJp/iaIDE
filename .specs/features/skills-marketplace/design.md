# Skills Marketplace Design

**Spec**: `.specs/features/skills-marketplace/spec.md`
**Status**: Approved (arquitetura aprovada no plano: "User has approved your plan." - `~/.claude/plans/quero-que-tenha-dentro-jolly-teacup.md`)

---

## Architecture Overview

Tudo que toca rede, disco ou o CLI roda no main; o renderer só chama IPC. Regras que mudam o que o usuário vê (parse dos catálogos, filtro, busca, ordenação, contagem, badges "Instalada"/"Atualização disponível", validação) ficam em `src/shared/skillsMarket.ts`, puro e testado com Vitest (lição L-001: não há testes de DOM).

```mermaid
flowchart LR
  UI[MarketplaceView / SkillsPanel] -- call --> IPC[handlers em main/index.ts]
  IPC --> CAT[MarketCatalog<br/>main/services/skillsMarket.ts]
  IPC --> INS[SkillInstaller<br/>main/services/skillInstaller.ts]
  IPC --> CLI[PluginCli<br/>main/services/pluginCli.ts]
  CAT -- net.fetch --> TL[(Tech Leads registry)]
  CAT -- net.fetch --> SS[(skills.sh API)]
  CAT -- net.fetch --> GH[(GitHub API / raw)]
  CAT -- kvGet/kvSet --> KV[(SQLite KV, cache 1h)]
  INS -- tmp + rename --> FS[(~/.claude/skills · repo/.claude/skills)]
  INS -- shell.trashItem --> TRASH[(Lixeira)]
  CLI -- execFile login shell --> CC[claude plugin ...]
  CAT & INS & CLI -.pure rules.-> SH[shared/skillsMarket.ts]
```

Fluxo de instalação de skill avulsa: renderer manda `{item, scope:{kind:'global'}|{kind:'project', projectId}, replace}` → main resolve o destino (`claudeHome/skills` ou `projects.get(id).repoPath/.claude/skills`) → `MarketCatalog.resolve(item)` dá a lista de arquivos (path relativo + URL) e a versão → `SkillInstaller.install` valida, baixa num dir temporário irmão do destino, grava `.iaide-source.json`, troca atômica (`rename`; com `replace`, a pasta antiga vai antes para a Lixeira) → push `skills:changed`.

---

## Code Reuse Analysis

| Component | Location | How to Use |
| --- | --- | --- |
| `readClaudeConfig`, `skillsIn` | `src/main/services/claudeConfig.ts` | Fonte da aba Skills (mesma lista que o Claude vê) |
| `frontmatterDescription` | `src/main/services/claudeConfig.ts:39` | Mover a parte de parse de texto para `shared/skillsMarket.ts` (`frontmatterField(text, key)`) e reusar no GitHub; a versão de arquivo passa a chamá-la |
| `loginShell` | `src/main/index.ts:88` | Base para `PluginCli`; mesmo shell de login (PATH do usuário) |
| `net.fetch` + `kvGet/kvSet` | `index.ts` `'pricing:update'`, `src/main/db/index.ts:127` | Fetch no main, cache no KV |
| Escrita atômica temp + rename | `src/main/services/envFiles.ts` `write` | Mesmo padrão no installer |
| `shell.trashItem` | `index.ts` `trashSessions` | Remoção e substituição vão para a Lixeira |
| `dialog:confirm` | `index.ts` | Confirmações de remover / reinstalar / desinstalar / comando de plugin |
| `call`, `useQuery`, `useEvent`, `errorText` | `src/renderer/src/lib/api.ts` | UI |
| `Tabs`, `Button`, `Dialog`, `Empty`, `ErrorNote`, `inputClass` | `src/renderer/src/components/ui.tsx` | UI |
| `ProjectService.get` | `src/main/services/git.ts` | `projectId` → `repoPath` |

### Integration Points

| System | Integration Method |
| --- | --- |
| IPC | Novos canais em `IpcApi` (`src/shared/types.ts`) e no objeto `handlers` |
| Preferências | `Preferences.skillRepos: string[]` (default `['anthropics/skills']`), clamp em `withDefaults` |
| Navegação | `View` `{kind:'marketplace', projectId?: string}`; `InspectorTab` `'skills'` |
| Eventos | `IpcEvents['skills:changed']: { scope: 'global' \| 'project'; root: string }` |

---

## Components

### shared/skillsMarket.ts (puro)

- **Purpose**: Tipos, parsers das fontes, regras de exibição e validação.
- **Interfaces**:
  - `parseTechLeads(json): MarketItem[]`, `parseSkillsSh(json): MarketItem[]` (ordem installs desc), `parseGithubTree(repo, json): GithubSkillDir[]`, `parsePluginsAvailable(json): MarketItem[]`, `parsePluginsInstalled(json): InstalledPlugin[]`
  - `filterItems(items, query, category): MarketItem[]` (sem acento/caixa), `categoriesOf(items): string[]`
  - `groupSkills(skills, query): SkillGroup[]` (Projeto/Global/Plugins, ordem alfabética, contagem filtrada)
  - `installedLabel(name, installedGlobal, installedProject, projectName): string | null`
  - `updateAvailable(stored: SkillSourceMeta | null, remoteVersion: string | null): boolean`
  - `isSkillName`, `isSafeRelPath`, `isRepoSlug`, `isCliId`, `checkLimits(files)`, `frontmatterField(text, key)`
  - `SKM_ERR` (mensagens exatas do spec), `SKILL_LIMITS`
  - `parseCliResult(stdout): CliResult` (`ok` / `failed{message}` / `confirm{command, sha256}`)

### main/services/skillsMarket.ts - `MarketCatalog`

- **Purpose**: Buscar e cachear catálogos; resolver um item em arquivos para baixar; versão remota.
- **Interfaces**: `list(source, opts:{query?, repos?, force?})`, `skillMd(item)`, `resolve(item): ResolvedSkill`, `remoteVersion(meta): string | null`
- **Dependencies**: `fetch` injetado (`net.fetch` com timeout 20 s via `AbortSignal.timeout`), `cache` KV injetado, `token()` (`gh auth token`, opcional).
- **Reuses**: parsers do shared.

### main/services/skillInstaller.ts - `SkillInstaller`

- **Purpose**: Gravar, substituir, remover e ler skills avulsas.
- **Interfaces**: `install(resolved, destDir, {replace}): InstalledSkill`, `remove(skillsDir, name)`, `readSkillMd(skillsDir, name)`, `installedNames(skillsDir): Set<string>`, `sourceMeta(skillsDir, name)`
- **Dependencies**: `download(url): Promise<Buffer>` e `trash(path)` injetados (testável sem rede).
- **Reuses**: padrão temp+rename de `envFiles.ts`.

### main/services/pluginCli.ts - `PluginCli`

- **Purpose**: Rodar `claude plugin ...` com args validados e interpretar o `--json`.
- **Interfaces**: `available()`, `installed()`, `install(id, scope, cwd, acceptSha?)`, `update(id, scope, cwd)`, `uninstall(id, scope, cwd)`, `addMarketplace(source)`
- **Dependencies**: `run(cwd, args): Promise<{code, stdout, stderr}>` injetado (main usa login shell com args entre aspas simples, só após `isCliId`).

### Renderer

- `features/marketplace/MarketplaceView.tsx` - abas, busca, categoria, lista, preview, botão Instalar/Reinstalar/Atualizar/Desinstalar.
- `features/marketplace/InstallTarget.tsx` - seletor Global / Projeto ▾.
- `features/skills/SkillsPanel.tsx` - aba Skills do Inspector.

---

## Data Models

```typescript
type MarketSource = 'plugins' | 'techleads' | 'skillssh' | 'github'

interface MarketItem {
  id: string                // estável por fonte: 'techleads:<name>', 'skillssh:<owner/repo>/<skillId>', 'github:<owner/repo>:<dir>', 'plugins:<pluginId>'
  source: MarketSource
  kind: 'skill' | 'plugin'
  name: string
  description: string
  category?: string
  author?: string           // repo de origem / marketplace
  installs?: number
  ref: { repo?: string; path?: string; files?: string[]; contentHash?: string; pluginId?: string }
}

interface SkillSourceMeta {     // <skill>/.iaide-source.json
  source: Exclude<MarketSource, 'plugins'>
  itemId: string
  repo: string
  path: string
  version: string               // contentHash (techleads) ou SHA da árvore git (github/skills.sh)
  installedAt: string
}

type InstallScope = { kind: 'global' } | { kind: 'project'; projectId: string }
```

---

## Error Handling Strategy

| Error Scenario | Handling | User Impact |
| --- | --- | --- |
| Fonte fora do ar / HTTP ≠ 200 / JSON inválido | `MarketCatalog` lança `SKM_ERR.load(fonte, motivo)` | Mensagem na aba + "Tentar de novo"; outras abas ok |
| GitHub 403/429 | `SKM_ERR.rateLimit` | Mensagem do spec |
| Download > 20 s | `AbortSignal.timeout(20000)` → `SKM_ERR.timeout(arquivo)` | Nada gravado |
| Validação falha | Installer recusa antes de criar o temp | Mensagem do spec; destino intacto |
| Falha no meio | temp apagado no `finally`; rename só no fim | Destino intacto |
| CLI `outcome: failed` | `message` do JSON vira erro | Mensagem do CLI no item |
| CLI ausente | stdout sem JSON + "command not found" | "Claude Code CLI não encontrado" |

---

## Risks & Concerns

| Concern | Location (file:line) | Impact | Mitigation |
| --- | --- | --- | --- |
| `loginShell` recebe uma string de comando | `src/main/index.ts:88` | Injeção de shell se ids viessem crus | `PluginCli` só aceita ids que passam `isCliId`/`isRepoSlug` e cita cada arg com aspas simples; teste cobre id com `;` |
| `claudeConfig.ts` sem testes | `src/main/services/claudeConfig.ts` | Aba Skills depende dele | T4 adiciona `tests/claude-config.test.ts` para skills (global/projeto/plugin) |
| Formato do `--json` quando o plugin declara comando | não observado ao vivo | Pode não bater com `shownCommand.sha256` | Parse tolerante: qualquer `shownCommand{command, sha256}` com `outcome ≠ ok` vira confirmação; caso desconhecido mostra a `message` do CLI. Incerto - nenhum plugin com comando testado |
| `projectPath` do `plugin list` vem com `realpath` (`/private/var/...`) | saída observada | "Instalado (projeto)" falharia por path | Comparar com `fs.realpathSync(repoPath)` |
| Renderer escolher caminho de escrita | IPC | Escrever fora de `skills/` | Renderer só manda `projectId` e nome; main resolve |

---

## Tech Decisions

| Decision | Choice | Rationale |
| --- | --- | --- |
| Lista de plugins | `claude plugin list --available --json` em vez de ler `marketplace.json` | O CLI já junta todos os marketplaces e traz `installCount`; observado: `claude-plugins-official` (314) + `anthropic-plugin-directory` (3604) |
| Versão GitHub/skills.sh | SHA da árvore git da pasta (`git/trees/HEAD?recursive=1`, entrada `type: tree`) | Muda a cada alteração na pasta; uma chamada por repo |
| Download de arquivos GitHub | `raw.githubusercontent.com/<repo>/<sha do commit>/<path>` | Fixa a versão que foi resolvida |
| skills.sh → pasta | Na árvore do repo `source`, a pasta com `SKILL.md` cujo nome é `skillId`; senão a cujo frontmatter `name` é `skillId` | API não traz o path |
| Hash Tech Leads | sha256 incremental: para cada arquivo em ordem de path, `update(path)` e depois `update(bytes)` | `computeSkillContentHash` em `tech-leads-club/agent-skills/libs/core/src/lib/services/registry.service.ts`; conferido em 3 skills do `main` em 2026-11-04 |
| URL Tech Leads | `raw.githubusercontent.com/tech-leads-club/agent-skills/main/packages/skills-catalog/skills/<path>/<file>`, cada segmento com `encodeURIComponent` | Paths têm `(categoria)`; o hash detecta registry e arquivos de commits diferentes |
| Cache | KV `market:<fonte>[:<repo>]` = `{at, data}`; skills.sh não cacheia (busca) | Padrão `pricing` |
