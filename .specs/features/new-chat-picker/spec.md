# New Chat Picker Specification

**Approved**: 2026-11-26 - user: "sim"

## Problem Statement

Com o olho ligado ("Mostrar só chats em execução") a barra lateral esconde os projetos sem chat rodando, e o `+` de "Novo chat" fica dentro da faixa de cada projeto. Para abrir um chat num projeto escondido o usuário precisa desligar o olho, achar o projeto e ligar o olho de novo. Um `+` ao lado do olho abre um novo chat em qualquer projeto, sempre na branch principal (main/master) dele.

## Goals

- [ ] Abrir um novo chat em qualquer projeto em dois cliques, com o olho ligado ou desligado.
- [ ] O chat aberto por esse botão sempre roda na branch principal do projeto, sem trocar a branch de nenhuma worktree existente.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Campo de busca, cor ou emoji no seletor | Usuário escolheu "Menu nativo" |
| `git fetch`/`pull` da branch principal antes de abrir | Não pedido; o chat abre no estado local da branch |
| Mudar o `+` "Novo chat" da faixa de cada projeto | Pedido é um botão novo no cabeçalho; o `+` do projeto continua abrindo na worktree principal |
| Trocar a branch da worktree principal para main/master | Usuário escolheu "Criar worktree da main"; spec `branch-safety` evita mover o HEAD do principal |
| Atalho de teclado | Não pedido |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| O que é "branch principal" | A branch principal efetiva do projeto (`WorktreeService.principal`): a escolhida no menu do projeto, senão `origin/HEAD` → `main` → `master` | Usuário escolheu "Branch main/master"; depois que `principal-branch` entrou na main, escolheu "Usar a escolhida (Recomendado)" em 2026-11-26 | y |
| Seletor de projeto | Menu nativo (o mesmo do clique direito), um item por projeto com o nome dele | Usuário escolheu "Menu nativo (Recomendado)" | y |
| Worktree principal fora da branch padrão e nenhuma worktree nela | Cria uma worktree da branch padrão numa pasta separada, temporária, e abre o chat nela | Usuário escolheu "Criar worktree da main (Recomendado)" | y |
| Alguma worktree já está na branch padrão | Abre nela, sem criar nada | git não deixa a mesma branch em duas pastas | y |
| Ordem dos projetos no menu | A ordem da barra lateral: fixados primeiro, depois por nome (`sortProjects`) | Mesma ordem que o usuário já vê | n |
| Projetos listados no menu | Todos, inclusive os escondidos pelo olho e os recolhidos | É o motivo do botão | n |
| Pasta da worktree criada | `<pasta de worktrees>/<projeto>/<branch com / trocado por ->`, título = nome da branch, marcada como temporária | Mesmo lugar e formato das demandas isoladas; temporária some quando fica limpa e sem terminal aberto (`sweep`) | n |
| Branch padrão só existe no remoto | `git worktree add <pasta> <branch>` cria a branch local rastreando `origin/<branch>` | Comportamento do próprio git | n |
| Ícone e posição | `Plus` do lucide, entre o olho e "Adicionar projeto" | Pedido: "do lado do olho"; mesmo ícone do "Novo chat" do projeto | n |
| Onde aparece erro | Na área de erro que já existe no topo da lista de projetos | Mesmo lugar do erro de "Adicionar projeto" | n |
| Worktree na branch principal com a pasta apagada fora do git | `git worktree prune` antes de procurar; depois vale NC-06 | Achado F4 do Verifier; usuário escolheu "Limpar e recriar (Recomendado)" em 2026-11-26 | y |
| Linha do projeto como placa (`project-badge`) diferente do print | Placa é o esperado | Usuário escolheu "Sim, placa é o certo (Recomendado)" em 2026-11-26 (AD-001) | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Novo chat em um projeto pelo cabeçalho ⭐ MVP

**User Story**: Como usuário com o olho ligado, quero abrir um novo chat em qualquer projeto pelo cabeçalho "Projetos" para não precisar desligar o filtro e procurar o projeto.

**Why P1**: É o pedido inteiro.

**Acceptance Criteria**:

1. NC-01: The system SHALL mostrar no cabeçalho "Projetos" um botão `+` com rótulo "Novo chat em um projeto" logo depois do olho e antes de "Adicionar projeto", no cabeçalho de `.specs/features/new-chat-picker/captures/sidebar-projetos.png`.
2. NC-02: WHEN o usuário clica em "Novo chat em um projeto" THEN o sistema SHALL abrir um menu com um item por projeto, rotulado com o nome do projeto, na ordem de `sortProjects`, incluindo projetos escondidos pelo olho ou recolhidos.
3. NC-03: IF não há nenhum projeto THEN o menu SHALL ter um único item desabilitado "Nenhum projeto".
4. NC-04: WHEN o usuário escolhe um projeto no menu THEN o sistema SHALL abrir um novo chat do Claude na pasta da branch principal desse projeto (NC-05, NC-06) e mostrar essa worktree.
5. NC-05: WHEN uma worktree do projeto está na branch principal THEN o sistema SHALL usar a pasta dessa worktree, sem criar worktree.
6. NC-06: IF nenhuma worktree do projeto está na branch principal THEN o sistema SHALL criar uma worktree temporária da branch principal em `<pasta de worktrees>/<projeto>/<branch com / trocado por ->`, com título igual ao nome da branch, e usar essa pasta.
7. NC-07: The system SHALL nunca trocar a branch de uma worktree existente ao abrir um chat por esse botão.
8. NC-08: The system SHALL tomar como branch principal a branch principal efetiva do projeto (spec `principal-branch`, PRB-06): a escolhida em "Branch principal…", e sem escolha o nome de `origin/HEAD`, senão `main` se existir localmente, senão `master` se existir localmente.
9. NC-09: IF o projeto não tem `origin/HEAD`, `main` nem `master` THEN o sistema SHALL não abrir chat e SHALL mostrar "<projeto> não tem branch main/master" na área de erro da lista de projetos.
10. NC-10: IF criar a worktree falha THEN o sistema SHALL não abrir chat e SHALL mostrar a mensagem do erro na área de erro da lista de projetos.
11. NC-11: WHEN o usuário fecha o menu sem escolher THEN o sistema SHALL não abrir chat nem criar worktree.
12. NC-12: WHEN uma worktree é criada por NC-06 THEN a barra lateral SHALL listá-la no projeto sem reiniciar o app.
13. NC-13: IF a worktree na branch principal tem a pasta apagada fora do git THEN o sistema SHALL rodar `git worktree prune` no projeto e seguir NC-06, criando a worktree de novo.

**Independent Test**: Projeto A com a principal em `feat/x` e sem worktree na `main`; projeto B com a principal na `main`. Ligar o olho com nada rodando. `+` → B: chat abre na principal de B. `+` → A: aparece worktree `main` em A, chat abre nela, a principal de A continua em `feat/x`. `+` → A de novo: abre na mesma worktree `main`, sem criar outra.

---

## Edge Cases

- WHEN a branch padrão só existe como `origin/<branch>` THEN NC-06 SHALL criar a branch local rastreando o remoto e abrir nela. (NC-06)
- WHEN `origin/HEAD` aponta para `develop` THEN a branch principal SHALL ser `develop`, mesmo existindo `main`. (NC-08)
- WHEN a worktree na branch principal não é a principal (outra pasta) THEN NC-05 SHALL usar essa outra pasta. (NC-05)
- IF a pasta de NC-06 já existe no disco sem ser worktree THEN o sistema SHALL mostrar o erro de NC-10 e não apagar a pasta. (NC-10)

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| NC-01 | P1 | Tasks | Pending |
| NC-02 | P1 | Tasks | Pending |
| NC-03 | P1 | Tasks | Pending |
| NC-04 | P1 | Tasks | Pending |
| NC-05 | P1 | Tasks | Pending |
| NC-06 | P1 | Tasks | Pending |
| NC-07 | P1 | Tasks | Pending |
| NC-08 | P1 | Tasks | Pending |
| NC-09 | P1 | Tasks | Pending |
| NC-10 | P1 | Tasks | Pending |
| NC-11 | P1 | Tasks | Pending |
| NC-12 | P1 | Tasks | Pending |
| NC-13 | P1 | Verification | Pending |

**Coverage:** 13 total, 13 mapped to checks

---

## Differences from the source

The `+` is the addition the request asks for, placed where the request says ("do lado do olho").

| Source shows | Product shows | Confirmed |
| ------------ | ------------- | --------- |
| Project row flat on the panel | Project row as a raised plate (border, gradient, shadow) from `project-badge`, already on `main` and newer than the capture | y - AD-001 |

## Sources

- Pedido do usuário (2026-11-26): "Do lado do olho aí, eu quero um botãozinho de mais [...] eu escolho em qual projeto eu quero abrir um novo chat. E esse novo chat sempre vai ser aberto na branch principal do projeto."
- ![sidebar-projetos](captures/sidebar-projetos.png) - binding - cabeçalho "Projetos" com o olho ligado e "Adicionar projeto"; o `+` entra entre os dois
- `.specs/features/branch-safety/spec.md` - o app não move o HEAD do repositório principal sem pedido
- `.specs/features/principal-branch/spec.md` - a branch principal escolhida por projeto (PRB-06), que NC-08 segue
- `.specs/features/sidebar-running-filter/spec.md` - o olho e a worktree em foco continuam listados com ele ligado (RF-09)

---

## Success Criteria

- [ ] Com o olho ligado, abrir um chat num projeto escondido leva 2 cliques.
- [ ] Nenhuma branch de worktree existente muda ao usar o botão.
