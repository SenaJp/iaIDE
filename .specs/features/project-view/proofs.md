# project-view proofs

**HEAD**: a951aad
**Tree**: clean
**Result**: 43 pass, 0 fail; mutations 3 killed, 0 not

| Check | Proof | Ran | Passed | Result |
| --- | --- | --- | --- | --- |
| C1 | `walk - lateral com 3+ projetos mostra só placas; nenhuma linha de worktree ou card` | - | - | pass (Walked) |
| C2 | `walk - clicar na placa iaIDE mostra o cabeçalho "iaIDE" na área principal` | - | - | pass (Walked) |
| C3 | `npx vitest run tests/project-view.test.ts -t "active project from the view"` | 1 | 1 | pass |
| C4 | `npx vitest run tests/project-view.test.ts -t "project signals count pending and running"` | 1 | 1 | pass |
| C5 | `walk - hover na placa, clicar "+": abre aba Claude na worktree principal` | - | - | pass (Walked) |
| C6 | `npx vitest run tests/menus.test.ts -t "project menu without collapse"` | 1 | 1 | pass |
| C7 | `walk - cabeçalho "Projetos" sem o botão; ⌘⇧E não muda a lateral` | - | - | pass (Walked) |
| C8 | `npx vitest run tests/project-view.test.ts -t "running-only hides idle projects but keeps the active one"` | 1 | 1 | pass |
| C9 | `npx vitest run tests/project-view.test.ts -t "project chats include index, open tabs and unindexed live chats"` | 1 | 1 | pass |
| C10 | `npx vitest run tests/project-view.test.ts -t "groups in progress first then by calendar day"` | 1 | 1 | pass |
| C11 | `walk - layout grade num projeto com chat rodando: card com borda run, "Rodando · …", branch, "N msgs", tempo` | - | - | pass (Walked) |
| C12 | `walk - layout lista: linhas de uma altura com esses campos` | - | - | pass (Walked) |
| C13 | `walk - clicar num card retoma o chat na worktree dele; Enter com foco faz o mesmo` | - | - | pass (Walked) |
| C14 | `walk - fixar um chat mostra o pin e o move para cima; duplo clique abre o campo de nome` | - | - | pass (Walked) |
| C15 | `npx vitest run tests/project-view.test.ts -t "pages 60 chats and counts the rest"` | 1 | 1 | pass |
| C16 | `npx vitest run tests/project-view.test.ts -t "layout preference defaults to grid and keeps list"` | 1 | 1 | pass |
| C17 | `walk - mandar prompt num chat: card vai para "Em andamento" com "Rodando"; ao terminar mostra "Nova resposta"` | - | - | pass (Walked) |
| C18 | `npx vitest run tests/project-view.test.ts -t "chips follow principal order with counts"` | 1 | 1 | pass |
| C19 | `npx vitest run tests/project-view.test.ts -t "chip dot is wait over run over none"` | 1 | 1 | pass |
| C20 | `npx vitest run tests/project-view.test.ts -t "owner filter keeps only chats of that worktree"` | 1 | 1 | pass |
| C21 | `walk - botão direito no chip de uma worktree: "Copiar branch" copia; "Novo shell" abre shell nela` | - | - | pass (Walked) |
| C22 | `npx vitest run tests/project-view.test.ts -t "missing principal becomes a checkout chip"` | 1 | 1 | pass |
| C23 | `npx vitest run tests/project-view.test.ts -t "status filters"` | 1 | 1 | pass |
| C24 | `npx vitest run tests/project-view.test.ts -t "search ignores case, accents and edge spaces"` | 1 | 1 | pass |
| C25 | `npx vitest run tests/project-view.test.ts -t "filters combine"` | 1 | 1 | pass |
| C26 | `npx vitest run tests/shortcuts.test.ts -t "find key"` | 1 | 1 | pass |
| C27 | `walk - digitar "frete", Esc: campo vazio e lista completa` | - | - | pass (Walked) |
| C28 | `npx vitest run tests/project-view.test.ts -t "empty states and clearing filters"` | 1 | 1 | pass |
| C29 | `walk - tela do iaIDE mostra nome, "main" e "~/sites/iaIDE"` | - | - | pass (Walked) |
| C30 | `walk - "Nova demanda" abre o diálogo; "Mais ações" abre o menu do projeto` | - | - | pass (Walked) |
| C31 | `npx vitest run tests/project-view.test.ts -t "stats line"` | 1 | 1 | pass |
| C32 | `npx vitest run tests/readme-service.test.ts -t "picks the readme by name order, any case"` | 1 | 1 | pass |
| C33 | `walk - README do iaIDE cortado com esmaecimento; "Ver mais" expande, "Ver menos" recolhe` | - | - | pass (Walked) |
| C34 | `npx vitest run tests/readme.test.ts -t "drops the title matching the name and badge lines"` | 1 | 1 | pass |
| C35 | `npx vitest run tests/readme-service.test.ts -t "missing or unreadable readme gives null"` | 1 | 1 | pass |
| C36 | `npx vitest run tests/readme-service.test.ts -t "caps the read at 256 KB"` | 1 | 1 | pass |
| C37 | `npx vitest run tests/readme-service.test.ts -t "refuses a symlink out of the root"` | 1 | 1 | pass |
| C38 | `walk - clicar num link do README abre o navegador, a janela do app não navega` | - | - | pass (Walked) |
| C39 | `walk - abrir chat pela tela, clicar no nome do projeto no cabeçalho: volta para a Tela do Projeto` | - | - | pass (Walked) |
| C40 | `npx vitest run tests/project-view.test.ts -t "removed worktree goes to its project view"` | 1 | 1 | pass |
| C41 | `npx vitest run tests/project-view.test.ts -t "removed project goes to overview"` | 1 | 1 | pass |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |

## Mutations

| Mutation | Location | Killed |
| --- | --- | --- |
| C4: plate running count stops excluding chats with something pending | `src/shared/projectView.ts:221` | yes |
| C10: a chat at yesterday 00:00 falls out of Ontem (bound shifted) | `src/shared/projectView.ts:134` | yes |
| C37: root check without the separator (a sibling folder sharing the prefix counts as inside) | `src/main/services/readme.ts:27` | yes |
