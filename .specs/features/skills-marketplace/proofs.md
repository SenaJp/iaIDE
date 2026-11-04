# skills-marketplace proofs

**HEAD**: fe4f0c7
**Tree**: clean
**Result**: 78 pass, 0 fail; mutations 3 killed, 0 not

| Check | Proof | Ran | Passed | Result |
| --- | --- | --- | --- | --- |
| C1 | `npx vitest run tests/skills-market.test.ts -t "market tabs in order"` | 1 | 1 | pass |
| C2 | `npx vitest run tests/skills-market.test.ts -t "techleads registry parses name description category"` | 1 | 1 | pass |
| C3 | `npx vitest run tests/skills-market.test.ts -t "filter ignores case and accents"` | 1 | 1 | pass |
| C4 | `npx vitest run tests/skills-market.test.ts -t "filter by category"` | 1 | 1 | pass |
| C5 | `npx vitest run tests/skills-market.test.ts -t "skills.sh results sorted by installs"` | 1 | 1 | pass |
| C6 | `npx vitest run tests/skills-market.test.ts -t "skills.sh asks for 2 characters"` | 1 | 1 | pass |
| C7 | `npx vitest run tests/skills-market-service.test.ts -t "github lists folders with SKILL.md and descriptions"` | 1 | 1 | pass |
| C8 | `npx vitest run tests/skills-market-service.test.ts -t "skillMd fetches the remote SKILL.md"` | 1 | 1 | pass |
| C9 | `npx vitest run tests/skills-market.test.ts -t "install targets list global and every project"` | 1 | 1 | pass |
| C10 | `npx vitest run tests/skills-market.test.ts -t "install target preselects the open project"` | 1 | 1 | pass |
| C11 | `npx vitest run tests/skill-installer.test.ts -t "global install writes every file"` | 1 | 1 | pass |
| C12 | `npx vitest run tests/skill-installer.test.ts -t "project scope resolves to repoPath"` | 1 | 1 | pass |
| C13 | `walk - instalar skill Tech Leads em "Projeto": item mostra "Instalada (<projeto>)" e a mensagem` | - | - | pass (Walked) |
| C14 | `npx vitest run tests/skill-installer.test.ts -t "writes iaide-source.json"` | 1 | 1 | pass |
| C15 | `walk - clicar Instalar numa skill: botão desativado com "Instalando…" até terminar` | - | - | pass (Walked) |
| C16 | `npx vitest run tests/skill-installer.test.ts -t "installedNames needs SKILL.md"` | 1 | 1 | pass |
| C17 | `npx vitest run tests/skills-market.test.ts -t "skill groups in order with counts"` | 1 | 1 | pass |
| C18 | `npx vitest run tests/skills-market.test.ts -t "skills sorted by name"` | 1 | 1 | pass |
| C19 | `npx vitest run tests/skills-market.test.ts -t "group counts follow the search"` | 1 | 1 | pass |
| C20 | `npx vitest run tests/skill-installer.test.ts -t "readSkillMd returns the file text"` | 1 | 1 | pass |
| C21 | `npx vitest run tests/skills-market.test.ts -t "remove confirmation text"` | 1 | 1 | pass |
| C22 | `npx vitest run tests/skill-installer.test.ts -t "remove sends the folder to the trash"` | 1 | 1 | pass |
| C23 | `npx vitest run tests/skills-market.test.ts -t "plugin skills cannot be removed"` | 1 | 1 | pass |
| C24 | `npx vitest run tests/skills-market.test.ts -t "empty group reads Nenhuma skill"` | 1 | 1 | pass |
| C25 | `walk - aba Skills › "Buscar no Marketplace": view Marketplace com o projeto pré-selecionado` | - | - | pass (Walked) |
| C26 | `walk - com a aba Skills aberta, instalar pelo Marketplace e remover pela aba: a lista muda sem recarregar` | - | - | pass (Walked) |
| C27 | `npx vitest run tests/skills-market.test.ts -t "plugins available parse"` | 1 | 1 | pass |
| C28 | `npx vitest run tests/plugin-cli.test.ts -t "install global uses scope user"` | 1 | 1 | pass |
| C29 | `npx vitest run tests/plugin-cli.test.ts -t "install project runs in repoPath"` | 1 | 1 | pass |
| C30 | `npx vitest run tests/plugin-cli.test.ts -t "declared command needs confirmation"` | 1 | 1 | pass |
| C31 | `npx vitest run tests/plugin-cli.test.ts -t "cancelling the declared command installs nothing"` | 1 | 1 | pass |
| C32 | `npx vitest run tests/skills-market.test.ts -t "installed plugin label"` | 1 | 1 | pass |
| C33 | `npx vitest run tests/plugin-cli.test.ts -t "update runs with scope"` | 1 | 1 | pass |
| C34 | `npx vitest run tests/plugin-cli.test.ts -t "uninstall runs with scope"` | 1 | 1 | pass |
| C35 | `npx vitest run tests/plugin-cli.test.ts -t "marketplace add"` | 1 | 1 | pass |
| C36 | `npx vitest run tests/plugin-cli.test.ts -t "failed outcome surfaces the message"` | 1 | 1 | pass |
| C37 | `npx vitest run tests/skills-market.test.ts -t "updateAvailable compares versions"` | 1 | 1 | pass |
| C38 | `npx vitest run tests/skills-market.test.ts -t "newer remote shows Atualização disponível"` | 1 | 1 | pass |
| C39 | `npx vitest run tests/skill-installer.test.ts -t "update replaces folder and meta"` | 1 | 1 | pass |
| C40 | `npx vitest run tests/skills-market.test.ts -t "unknown remote version shows no badge"` | 1 | 1 | pass |
| C41 | `npx vitest run tests/skills-market-service.test.ts -t "skills without source meta are not checked"` | 1 | 1 | pass |
| C42 | `npx vitest run tests/skills-market.test.ts -t "reinstall action and prompt"` | 1 | 1 | pass |
| C43 | `npx vitest run tests/skill-installer.test.ts -t "reinstall trashes the existing folder"` | 1 | 1 | pass |
| C44 | `npx vitest run tests/skill-installer.test.ts -t "existing folder untouched without replace"` | 1 | 1 | pass |
| C45 | `npx vitest run tests/skills-market.test.ts -t "addRepo stores the slug"` | 1 | 1 | pass |
| C46 | `npx vitest run tests/skills-market.test.ts -t "addRepo refuses bad format"` | 1 | 1 | pass |
| C47 | `npx vitest run tests/skills-market-service.test.ts -t "repo without skills reports none found"` | 1 | 1 | pass |
| C48 | `npx vitest run tests/skills-market.test.ts -t "removeRepo drops the slug"` | 1 | 1 | pass |
| C49 | `npx vitest run tests/skills-market-service.test.ts -t "failed source message"` | 1 | 1 | pass |
| C50 | `npx vitest run tests/skills-market-service.test.ts -t "github rate limit message"` | 1 | 1 | pass |
| C51 | `npx vitest run tests/skill-installer.test.ts -t "download timeout message"` | 1 | 1 | pass |
| C52 | `npx vitest run tests/skill-installer.test.ts -t "refuses folder without SKILL.md"` | 1 | 1 | pass |
| C53 | `npx vitest run tests/skill-installer.test.ts -t "refuses invalid skill name"` | 1 | 1 | pass |
| C54 | `npx vitest run tests/skill-installer.test.ts -t "refuses unsafe paths"` | 1 | 1 | pass |
| C55 | `npx vitest run tests/skill-installer.test.ts -t "refuses skills over the limits"` | 1 | 1 | pass |
| C56 | `npx vitest run tests/skill-installer.test.ts -t "refuses techleads hash mismatch"` | 1 | 1 | pass |
| C57 | `npx vitest run tests/skill-installer.test.ts -t "failure leaves destination intact"` | 1 | 1 | pass |
| C58 | `npx vitest run tests/skill-installer.test.ts -t "missing project refused"` | 1 | 1 | pass |
| C59 | `npx vitest run tests/skills-market-service.test.ts -t "cache serves for an hour unless forced"` | 1 | 1 | pass |
| C60 | `npx vitest run tests/skill-installer.test.ts -t "scope resolves only through project id"` | 1 | 1 | pass |
| C61 | `npx vitest run tests/skill-installer.test.ts -t "remove refuses outside skills"` | 1 | 1 | pass |
| C62 | `npx vitest run tests/plugin-cli.test.ts -t "refuses ids with shell characters"` | 1 | 1 | pass |
| C63 | `npx vitest run tests/plugin-cli.test.ts -t "missing claude CLI message"` | 1 | 1 | pass |
| C64 | `npx vitest run tests/skills-market.test.ts -t "techleads hash matches registry algorithm"` | 1 | 1 | pass |
| C65 | `npx vitest run tests/claude-config.test.ts -t "lists global project and plugin skills"` | 1 | 1 | pass |
| C66 | `npx vitest run tests/claude-config.test.ts -t "enabledPlugins merge per plugin"` | 1 | 1 | pass |
| C67 | `npx vitest run tests/skills-service.test.ts -t "unknown worktree refused before any fs work"` | 1 | 1 | pass |
| C68 | `npx vitest run tests/skills-service.test.ts -t "cancelled replace leaves the folder and downloads nothing"` | 1 | 1 | pass |
| C69 | `npx vitest run tests/skills-service.test.ts -t "install takes the item from main's catalog by id"` | 1 | 1 | pass |
| C70 | `npx vitest run tests/skills-service.test.ts -t "techleads skill without contentHash is refused"` | 1 | 1 | pass |
| C71 | `npx vitest run tests/skill-installer.test.ts -t "refuses symlinked skills dirs and skill folders"` | 1 | 1 | pass |
| C72 | `npx vitest run tests/skills-service.test.ts -t "update check skips a repo that is not owner/repo"` | 1 | 1 | pass |
| C73 | `npx vitest run tests/skills-service.test.ts -t "github sizes refuse an oversized skill before any download"` | 1 | 1 | pass |
| C74 | `npx vitest run tests/skill-installer.test.ts -t "bounded reader stops past 1 MB"` | 1 | 1 | pass |
| C75 | `npx vitest run tests/skills-market-service.test.ts -t "github 403 is the rate limit only when GitHub says so"` | 1 | 1 | pass |
| C76 | `npx vitest run tests/skills-market-service.test.ts -t "gh token is read again until found and on Recarregar"` | 1 | 1 | pass |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |

## Mutations

| Mutation | Location | Killed |
| --- | --- | --- |
| skills:* handlers accept any root path (knownRoot check dropped) | `src/main/services/skillsService.ts:44` | yes |
| Tech Leads resolve drops the registry contentHash (hash check skipped) | `src/main/services/skillsMarket.ts:252` | yes |
| market:install replaces an installed skill without asking (Reinstalar confirm dropped) | `src/main/services/skillsService.ts:67` | yes |
