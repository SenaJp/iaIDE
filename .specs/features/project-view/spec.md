# Project View Specification

**Approved**: 2026-11-29 - user: "Aprovo spec e tasks"

## Problem Statement

A barra lateral mostra Projeto → Worktree → Chats (até 6 cards por worktree). Com vários projetos e worktrees ela fica longa e cheia de cards, e o usuário perde o que está acontecendo. Ele quer a lateral só com os projetos e, ao clicar num projeto, uma tela na área principal com todos os chats daquele projeto, em grade ou lista, com o título e a descrição (README) do projeto no topo.

## Goals

- [ ] A barra lateral lista só projetos (uma placa por projeto), sem worktrees e sem cards de chat.
- [ ] Um clique no projeto abre a Tela do Projeto com todos os chats do usuário naquele projeto, filtráveis por worktree, status e busca.
- [ ] O topo da tela mostra nome, caminho e o início do README, com "Ver mais" para ler tudo.
- [ ] O usuário alterna grade/lista, e a escolha sobrevive a reiniciar o app.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Descrição do projeto editável no IAide | Usuário escolheu "README recolhido" |
| Grade/lista lembrada por projeto | Usuário escolheu "Global" |
| Imagens do README (badges, screenshots) | Caminhos relativos ao repo e URLs externas; a tela mostra o texto alternativo |
| Ordenação escolhida pelo usuário (nome, custo…) | Não pedido; ordem segue `sortChats` |
| Seleção múltipla / ações em lote nos chats | Não pedido |
| Prévia da última mensagem no card | Não pedido; card segue o status vivo atual |
| Virtualização da lista | Renderização paginada em blocos de 60 limita o DOM |
| Atalhos ⌘⌥↑/↓ entre projetos | Pertencem à spec `shortcuts` (ainda não aprovada); só uma nota lá |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Onde ficam as worktrees | Chips de filtro na Tela do Projeto ("Todas" + uma por worktree); o card mostra a branch | Usuário: "Na tela do projeto (Recomendado)" | y |
| Quais chats a tela lista | Todos os chats do usuário no projeto (`sessions:list` com `projectId`, `sidebar: true`), mais abas abertas e chats vivos ainda sem índice; busca e filtros Todos/Ativos/Aguardando/Fixados | Usuário: "Todos + filtros (Recomendado)" | y |
| Descrição no topo | README.md renderizado, recolhido em ~4 linhas; "Ver mais" expande no lugar | Usuário: "README recolhido (Recomendado)" | y |
| Memória grade/lista | Preferência global `projectLayout`, padrão `grid` | Usuário: "Global (Recomendado)" | y |
| Carregamento e paginação | A tela busca todos os chats do projeto de uma vez (teto 2000) e renderiza 60; "Mostrar mais" soma 60. Filtros, busca e contagens usam a lista inteira | Busca e contagens sobre uma página parcial dariam números errados | y (plano aprovado) |
| Lateral: o que a placa mostra | Mesma placa (cor, emoji, nome, pin), chip pendente atual (aguardando + novas respostas) e um ponto `run` com o nº de chats rodando; no hover, Fixar e "Novo chat" | Sinais de atenção sem listar chats | y (plano aprovado) |
| Lateral: "recolher tudo" e ⌘⇧E | Removidos (não há mais o que recolher); prefs `collapsedProjects`/`collapsedChats` deixam de existir; a seção "Projetos" continua minimizável (AD-002) | Sem worktrees na lateral o controle perde sentido | y (plano aprovado) |
| Filtro "só em execução" (olho) | Continua; esconde projetos sem chat em voo, salvo o projeto na tela | `filterHides` já opera por lista de pastas | y (plano aprovado) |
| Ações de worktree que estavam nas strips | Menu de contexto do chip (`worktreeMenu`); principal sem pasta vira chip esmaecido com "Fazer checkout na pasta raiz" | Nenhuma ação some | y (plano aprovado) |
| Volta da worktree para o projeto | Cabeçalho da worktree ganha o nome do projeto clicável antes do título | Navegação previsível de ida e volta | y (plano aprovado) |
| Filtros por visita | Chip, status e busca valem enquanto a tela do projeto está aberta; trocar de projeto volta para Todas/Todos/vazio | Só o layout foi pedido como lembrado | y (plano aprovado) |
| Grupos | "Em andamento" (pendente, rodando, só em segundo plano ou com aba aberta) primeiro; os demais por `lastAt`: Hoje, Ontem, Últimos 7 dias, Anteriores (dias de calendário locais); dentro de cada grupo, `sortChats` | Muitos chats ficam legíveis por recência | y (plano aprovado) |
| Busca | Substring do título, sem diferenciar maiúsculas nem acentos, espaços das pontas ignorados | Padrão de busca de lista | y (plano aprovado) |
| Arquivo README | Na raiz de `repoPath`, primeiro de `README.md`, `README.markdown`, `README` (nome sem diferenciar maiúsculas); lê até 256 KB; um link simbólico que sai da raiz não é lido | Mesmo teto de `envFiles`; guarda contra leitura fora do projeto (L-022) | y (plano aprovado) |
| Limpeza do README | Remove o primeiro `# título` quando igual ao nome do projeto (sem diferenciar maiúsculas) e linhas feitas só de imagens/badges; o que sobrar vazio conta como sem README | O nome já está no cabeçalho; badges viram ruído sem imagens | y (plano aprovado) |

**Open questions:** none - all resolved or logged above.

Dimensions: input bounds → README 256 KB e teto de 2000 chats; failure → README ilegível e worktree/projeto sumido (Edge Cases); state transitions → navegação projeto ↔ worktree (PVN); auth, rate limits, idempotency, expiry, observability e dependências externas N/A: UI local sobre índice e arquivos locais.

---

## User Stories

### P1: Lateral só com projetos ⭐ MVP

**User Story**: Como usuário, quero a lateral só com os nomes dos projetos, para não me perder em dezenas de cards.

**Why P1**: Pedido direto.

**Acceptance Criteria**:

1. PSB-01: The system SHALL mostrar na seção "Projetos" uma placa por projeto, sem linhas de worktree e sem cards de chat.
2. PSB-02: WHEN o usuário clica numa placa de projeto THEN o sistema SHALL mostrar a Tela do Projeto daquele projeto na área principal.
3. PSB-03: WHILE a área principal mostra a Tela do Projeto ou uma worktree de um projeto, a placa desse projeto SHALL aparecer como ativa (anel de foco `focus` em volta da placa) e nenhuma outra.
4. PSB-04: The placa SHALL mostrar o nº de chats aguardando + com nova resposta do projeto num chip (como hoje) e, quando houver chats rodando (turno ou só em segundo plano) sem pendência, o nº deles ao lado de um ponto `run`.
5. PSB-05: WHEN o usuário clica em "Novo chat" na placa THEN o sistema SHALL abrir um chat na worktree principal como hoje (`quickChatPath`).
6. PSB-06: The menu de contexto da placa SHALL ter os itens de hoje menos "Recolher/Expandir".
7. PSB-07: The cabeçalho da seção "Projetos" SHALL não ter o botão "Recolher tudo/Expandir tudo", e ⌘⇧E SHALL não fazer nada.
8. PSB-08: WHILE o filtro "só em execução" está ligado, a lateral SHALL esconder os projetos sem chat em voo, exceto o projeto ativo (PSB-03).

**Independent Test**: Abrir o app: só placas de projeto; clicar numa abre a tela dela e a placa fica com anel.

---

### P1: Tela do Projeto com todos os chats ⭐ MVP

**User Story**: Como usuário, quero ver todos os chats de um projeto numa tela, para acompanhar e retomar conversas sem procurar na lateral.

**Why P1**: Pedido direto.

**Acceptance Criteria**:

1. PVC-01: WHEN a Tela do Projeto abre THEN o sistema SHALL listar os chats do usuário de todas as worktrees do projeto (sem sessões background nem sessões sem prompt), mais as abas de chat abertas e os chats vivos do projeto que ainda não estão no índice.
2. PVC-02: The tela SHALL mostrar primeiro o grupo "Em andamento" (chats pendentes, rodando, só em segundo plano ou com aba aberta) e depois os grupos "Hoje", "Ontem", "Últimos 7 dias" e "Anteriores" por `lastAt`, omitindo grupos vazios; dentro de cada grupo a ordem SHALL ser a de `sortChats`.
3. PVC-03: WHILE o layout é grade, cada chat SHALL ser um card com borda de estado, título em até 3 linhas, a linha de status de `chatCard`, a branch da worktree dona, o nº de mensagens e o tempo relativo.
4. PVC-04: WHILE o layout é lista, cada chat SHALL ser uma linha de uma altura com ponto de estado, título em 1 linha, branch, status, nº de mensagens e tempo relativo.
5. PVC-05: WHEN o usuário clica num card ou linha (ou aperta Enter nele) THEN o sistema SHALL abrir o chat como a lateral faz hoje (`openChat`).
6. PVC-06: The card e a linha SHALL oferecer fixar/desafixar e apagar no hover, renomear com duplo clique e o menu de contexto de chat atual.
7. PVC-07: WHEN há mais de 60 chats para os filtros atuais THEN a tela SHALL mostrar os 60 primeiros e um botão "Mostrar mais (N restantes)"; cada clique SHALL somar 60.
8. PVC-08: WHEN o usuário clica no botão de grade ou de lista THEN o sistema SHALL trocar o layout e salvar `projectLayout`, que vale para todos os projetos e sobrevive a reiniciar.
9. PVC-09: WHEN um chat muda de estado ou o índice muda THEN a tela SHALL refletir o novo status e posição sem recarregar a tela.

**Independent Test**: Abrir um projeto com chats em 2 worktrees: todos aparecem agrupados; alternar para lista e reiniciar o app: continua lista.

---

### P1: Filtros e busca ⭐ MVP

**User Story**: Como usuário, quero filtrar por worktree, estado e título, para achar um chat entre muitos.

**Why P1**: Sem filtros "todos os chats" vira a mesma bagunça.

**Acceptance Criteria**:

1. PVF-01: The tela SHALL mostrar um chip "Todas" e um chip por worktree do projeto, na ordem de `principalRows` (principal primeiro), cada um com o nº de chats dele.
2. PVF-02: The chip de worktree SHALL mostrar um ponto `wait` se algum chat dela aguarda o usuário, senão um ponto `run` se algum está em voo, senão nenhum.
3. PVF-03: WHEN o usuário clica num chip de worktree THEN a tela SHALL listar só chats cuja worktree dona (`ownerPath`) é aquela; WHEN clica em "Todas" THEN SHALL listar de todas.
4. PVF-04: WHEN o usuário abre o menu de contexto de um chip de worktree THEN o sistema SHALL mostrar o `worktreeMenu` e executar as mesmas ações que a strip executava (novo Claude, novo shell, abrir em, copiar branch/caminho, fechar terminais, apagar conversas, remover worktree).
5. PVF-05: IF a branch principal não tem pasta aberta THEN o chip dela SHALL aparecer esmaecido e, ao clicar, oferecer "Fazer checkout na pasta raiz" com a mesma confirmação da strip atual.
6. PVF-06: WHEN o usuário escolhe "Ativos" THEN a tela SHALL listar só os chats do grupo "Em andamento"; "Aguardando" SHALL listar só os aguardando ou com nova resposta; "Fixados" só os fixados; "Todos" sem filtro de estado.
7. PVF-07: WHEN o usuário digita na busca THEN a tela SHALL listar só chats cujo título contém o texto, sem diferenciar maiúsculas nem acentos e ignorando espaços nas pontas.
8. PVF-08: The chip, o filtro de estado e a busca SHALL combinar entre si (E lógico).
9. PVF-09: WHEN o usuário aperta ⌘F (Ctrl+F fora do macOS) na Tela do Projeto THEN o campo de busca SHALL ganhar foco; WHEN aperta Esc no campo com texto THEN o texto SHALL ser apagado.
10. PVF-10: IF os filtros não deixam nenhum chat THEN a tela SHALL mostrar "Nenhum chat com esses filtros" e um botão "Limpar filtros" que volta para Todas/Todos/busca vazia.

**Independent Test**: Num projeto com 3 worktrees, clicar no chip "feat/x", escolher "Fixados" e buscar "frete": só os chats fixados de feat/x com "Frete" no título.

---

### P1: Cabeçalho com README ⭐ MVP

**User Story**: Como usuário, quero ver nome e descrição do projeto no topo, para lembrar do que se trata sem abrir o repo.

**Why P1**: Pedido direto.

**Acceptance Criteria**:

1. PVH-01: The cabeçalho SHALL mostrar emoji (se houver), nome do projeto, branch principal e o caminho do repositório abreviado com `~`.
2. PVH-02: The cabeçalho SHALL ter os botões "Novo chat" (mesmo efeito de PSB-05), "Nova demanda" (abre o diálogo "Nova demanda") e "Mais ações", que abre o `projectMenu` sem "Recolher/Expandir".
3. PVH-03: The cabeçalho SHALL mostrar o resumo "N chats · N worktrees", seguido de "N rodando" e "N aguardando você" quando maiores que zero.
4. PVR-01: WHEN a tela abre THEN o sistema SHALL ler o README da raiz do projeto (primeiro de `README.md`, `README.markdown`, `README`, nome sem diferenciar maiúsculas) e mostrá-lo como markdown.
5. PVR-02: WHILE o README renderizado passa de ~4 linhas de altura (96 px), a tela SHALL mostrá-lo cortado com esmaecimento e um botão "Ver mais"; WHEN o usuário clica THEN SHALL mostrar tudo e o botão SHALL virar "Ver menos".
6. PVR-03: The README SHALL não mostrar o primeiro título `#` quando ele é igual ao nome do projeto (sem diferenciar maiúsculas) nem linhas feitas só de imagens/badges, e SHALL mostrar o texto alternativo no lugar de imagens.
7. PVR-04: IF não há README, ele está vazio depois da limpeza de PVR-03 ou a leitura falha THEN a tela SHALL mostrar "Sem README.md na raiz do projeto" em texto discreto.
8. PVR-05: The leitura SHALL parar em 256 KB e SHALL recusar um README que é link simbólico para fora da raiz do projeto.
9. PVR-06: WHEN o usuário clica num link http(s) do README THEN o sistema SHALL abri-lo no navegador externo.

**Independent Test**: Abrir o projeto iaIDE: aparece o começo do README sem o "# IAide" repetido; "Ver mais" expande.

---

### P1: Navegação projeto ↔ worktree ⭐ MVP

**User Story**: Como usuário, quero voltar do chat para a tela do projeto com um clique.

**Why P1**: Sem worktrees na lateral, a volta precisa existir na tela.

**Acceptance Criteria**:

1. PVN-01: The cabeçalho da worktree SHALL mostrar o nome do projeto antes do título da worktree, como botão.
2. PVN-02: WHEN o usuário clica no nome do projeto no cabeçalho da worktree THEN o sistema SHALL mostrar a Tela do Projeto dele.
3. PVN-03: IF a worktree na tela é removida THEN o sistema SHALL mostrar a Tela do Projeto dela (em vez da Visão geral).
4. PVN-04: IF o projeto da tela é removido do IAide THEN o sistema SHALL mostrar a Visão geral.

**Independent Test**: Abrir um chat pela tela do projeto, clicar no nome do projeto no cabeçalho: volta para a tela.

---

## Edge Cases

- WHEN o projeto não tem nenhum chat THEN a tela SHALL mostrar "Nenhum chat neste projeto ainda" e o botão "Novo chat".
- WHILE os chats ainda estão carregando, a tela SHALL mostrar "Carregando chats…" no lugar da lista.
- IF a consulta de chats falha THEN a tela SHALL mostrar o erro com `ErrorNote` e um botão "Tentar de novo".
- WHEN um chat vive numa worktree aninhada (`.claude/worktrees/x` dentro do repo) THEN ele SHALL contar só para a worktree mais interna.
- WHEN a aba aberta ainda não tem transcript THEN o chat SHALL aparecer em "Em andamento" com título "Nova conversa" e tempo "nova".

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| PSB-01 | P1: Lateral só com projetos | Tasks | Pending |
| PSB-02 | P1: Lateral só com projetos | Tasks | Pending |
| PSB-03 | P1: Lateral só com projetos | Tasks | Pending |
| PSB-04 | P1: Lateral só com projetos | Tasks | Pending |
| PSB-05 | P1: Lateral só com projetos | Tasks | Pending |
| PSB-06 | P1: Lateral só com projetos | Tasks | Pending |
| PSB-07 | P1: Lateral só com projetos | Tasks | Pending |
| PSB-08 | P1: Lateral só com projetos | Tasks | Pending |
| PVC-01 | P1: Tela do Projeto | Tasks | Pending |
| PVC-02 | P1: Tela do Projeto | Tasks | Pending |
| PVC-03 | P1: Tela do Projeto | Tasks | Pending |
| PVC-04 | P1: Tela do Projeto | Tasks | Pending |
| PVC-05 | P1: Tela do Projeto | Tasks | Pending |
| PVC-06 | P1: Tela do Projeto | Tasks | Pending |
| PVC-07 | P1: Tela do Projeto | Tasks | Pending |
| PVC-08 | P1: Tela do Projeto | Tasks | Pending |
| PVC-09 | P1: Tela do Projeto | Tasks | Pending |
| PVF-01 | P1: Filtros e busca | Tasks | Pending |
| PVF-02 | P1: Filtros e busca | Tasks | Pending |
| PVF-03 | P1: Filtros e busca | Tasks | Pending |
| PVF-04 | P1: Filtros e busca | Tasks | Pending |
| PVF-05 | P1: Filtros e busca | Tasks | Pending |
| PVF-06 | P1: Filtros e busca | Tasks | Pending |
| PVF-07 | P1: Filtros e busca | Tasks | Pending |
| PVF-08 | P1: Filtros e busca | Tasks | Pending |
| PVF-09 | P1: Filtros e busca | Tasks | Pending |
| PVF-10 | P1: Filtros e busca | Tasks | Pending |
| PVH-01 | P1: Cabeçalho com README | Tasks | Pending |
| PVH-02 | P1: Cabeçalho com README | Tasks | Pending |
| PVH-03 | P1: Cabeçalho com README | Tasks | Pending |
| PVR-01 | P1: Cabeçalho com README | Tasks | Pending |
| PVR-02 | P1: Cabeçalho com README | Tasks | Pending |
| PVR-03 | P1: Cabeçalho com README | Tasks | Pending |
| PVR-04 | P1: Cabeçalho com README | Tasks | Pending |
| PVR-05 | P1: Cabeçalho com README | Tasks | Pending |
| PVR-06 | P1: Cabeçalho com README | Tasks | Pending |
| PVN-01 | P1: Navegação | Tasks | Pending |
| PVN-02 | P1: Navegação | Tasks | Pending |
| PVN-03 | P1: Navegação | Tasks | Pending |
| PVN-04 | P1: Navegação | Tasks | Pending |

**Coverage:** 40 total, 40 mapped to tasks, 0 unmapped.

## Sources

- Pedido do usuário (2026-11-29): "na lateral ter somente os nomes de projetos e quando clicar ser aberto uma tela e eu visualizar todos os chats daquele projeto, tendo a possibilidade de exibicao em grid ou lista. na parte superior da tela o título do projeto e uma breve descrição, usando o read-me talvez, algo que as vezes só mostre o início e eu precise clicar um ver mais"
- `.specs/features/sidebar-chats/spec.md` - regras de card (`chatCard`), visibilidade e ordem reutilizadas; a lista de chats da lateral passa a ser substituída por esta feature.

## Success Criteria

- [ ] A lateral cabe na tela com todos os projetos, sem rolagem causada por chats.
- [ ] Achar um chat antigo de um projeto leva no máximo: clique no projeto + digitar parte do título.
