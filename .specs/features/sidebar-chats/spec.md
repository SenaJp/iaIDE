# Sidebar Chats Specification

**Approved**: 2026-11-06 - user: "sim"

> **Nota (2026-11-29):** a lista de chats da barra lateral (cards por worktree, limite de 6) foi substituída pela feature `project-view`: a lateral lista só projetos e os chats aparecem na Tela do Projeto. As regras de card (`chatCard`), de ordem e o chat rápido (QC) continuam valendo lá.

## Problem Statement

Hoje, para conversar com o Claude num projeto, o usuário passa pelo diálogo "Nova demanda", que pede um nome e cria uma branch ou worktree, mesmo quando ele só quer perguntar algo no repositório como está. Além disso, a lista de chats da barra lateral mostra conversas que o usuário não abriu: sessões background criadas pelo Claude Code (`sessionKind: "bg"`) e arquivos de sessão sem nenhuma mensagem. Os chats aparecem em linhas de 24px com título truncado numa linha, difíceis de ler e de distinguir pelo estado.

## Goals

- [ ] Um clique no projeto abre um chat no repositório principal, sem diálogo, sem branch e sem worktree; o título vem da primeira mensagem.
- [ ] A lista de chats da barra lateral mostra só conversas do usuário: nenhuma sessão background, nenhuma sessão vazia.
- [ ] Cada chat da barra lateral é um card com título de até 2 linhas e uma linha de status vivo e tempo.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Criar branch/worktree depois da primeira mensagem, com nome derivado dela | Usuário pediu chat sem worktree; demandas continuam pelo diálogo |
| Aninhar sessões background sob o chat pai | Usuário escolheu "Esconder da lateral" |
| Esconder sessões background do painel Sessões do inspetor e do uso/custo | Usuário escolheu esconder só da lateral |
| Prévia da última resposta do Claude no card | Usuário escolheu "Card com status", não "Card com prévia" |
| Métricas no card (mensagens, custo, PR, subagentes) | Usuário escolheu "Card com status", não "Card rico" |
| Redesenhar as linhas de projeto e de worktree (strips) | Pedido é sobre como os chats são exibidos |
| Mudar o limite de 6 chats por worktree | Não pedido |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Onde fica o novo chat rápido | O botão "+" da linha do projeto vira "Novo chat"; "Nova demanda" vira um ícone de branch ao lado e continua no menu | Escolha do usuário: "+ vira Novo chat" | y |
| Pasta do chat rápido | Caminho da worktree principal do projeto (a primeira de `git worktree list`), ou `repoPath` se a lista não carregou | É o repositório "como está", sem checkout novo | y |
| Título do chat rápido | Primeira mensagem do usuário (cortada em 140 caracteres), trocada depois pelo título que o Claude gera; "Nova conversa" antes da primeira mensagem | Comportamento atual de `toSession`; usuário: "o nome que fica vai ser depois da primeira mensagem" | y |
| Chat rápido no menu do projeto | Item "Novo chat" no topo do menu de contexto do projeto, antes de "Nova demanda" | Mesmo gesto do botão, também pelo menu | y |
| O que é sessão background | Transcript com alguma linha `sessionKind: "bg"` | Visto em 6 transcripts reais (Coinzz, TravelNow); o registro `agent-name` aparece também em chats normais e não serve | y |
| O que é sessão vazia | Transcript indexado sem nenhum prompt do usuário (`prompt_count` 0) | 2 stubs reais em Logzz_2.0 (só `ai-title`, `pr-link`, `cost-state`) apareciam como chats | y |
| Onde as sessões escondidas continuam | Painel Sessões do inspetor, com etiqueta "background" nas sessões background; uso e custo continuam contando | Escolha do usuário: "Esconder da lateral" | y |
| Aba aberta de chat que ainda não tem prompt | Continua listada (é o chat que o usuário acabou de abrir) | Regra atual: aba aberta sempre aparece | y |
| Troca de sessão dentro de uma aba | A aba só passa para outra sessão num `SessionStart` com `source` "clear" ou "resume"; eventos de outras sessões com o mesmo `IAIDE_PTY_ID` (processos filhos) não trocam a aba | Um claude filho herda o env da aba; hoje qualquer evento com outro `session_id` troca a aba | y |
| Índice existente | Versão do índice sobe, para reindexar uma vez e marcar as sessões background antigas | Padrão de `ensureVersion` | y |
| Status do card | Aguardando você / Nova resposta / Rodando · <ferramenta> / Rodando / Parado (aba aberta ociosa); chat sem aba: sem status | Rótulos de `STATE_LABEL` e `chatBadge` já usados | y |
| Tempo do card | "nova" para chat sem transcript; senão o tempo relativo de `ago()` | Comportamento atual da linha | y |
| Ações do card | Fixar/desafixar e apagar no hover, renomear com duplo clique e menu de contexto, como hoje | Escolha do usuário: "Pin e apagar no hover" | y |

**Open questions:** none - all resolved or logged above.

Remaining implicit-requirement dimensions (auth, rate limits, idempotency, expiry, external dependencies) N/A for this scope: local UI and local index only.

---

## User Stories

### P1: Novo chat sem demanda ⭐ MVP

**User Story**: Como usuário, quero abrir um chat no projeto com um clique, sem dar nome nem criar branch, para perguntar algo rápido.

**Why P1**: Pedido direto.

**Acceptance Criteria**:

1. QC-01: WHEN o usuário clica no botão "Novo chat" da linha do projeto THEN o sistema SHALL abrir uma aba do Claude (modo novo) na pasta da worktree principal do projeto e mostrar essa worktree, sem abrir diálogo.
2. QC-02: IF a lista de worktrees do projeto ainda não tem a principal THEN o novo chat SHALL abrir em `repoPath` do projeto.
3. QC-03: WHEN o usuário escolhe "Novo chat" no menu de contexto do projeto THEN o sistema SHALL fazer o mesmo que o botão "Novo chat".
4. QC-04: The system SHALL mostrar "Novo chat" como primeiro item do menu do projeto, seguido de "Nova demanda…".
5. QC-05: WHEN o usuário clica no botão "Nova demanda" (ícone de branch) da linha do projeto THEN o sistema SHALL abrir o diálogo "Nova demanda" como hoje.
6. QC-06: WHEN a primeira mensagem do usuário num chat é indexada THEN o título do chat SHALL ser essa mensagem; WHEN o Claude grava um título (`ai-title`) THEN o título SHALL passar a ser ele.

**Independent Test**: Clicar "Novo chat" num projeto: abre a aba do Claude na worktree "principal", sem diálogo, `git status` sem branch nova; mandar "corrigir frete": o card do chat mostra "corrigir frete".

---

### P1: Sem chats que o usuário não abriu ⭐ MVP

**User Story**: Como usuário, quero que a lista de chats mostre só minhas conversas, para não ver chats aparecendo do nada quando o Claude abre agentes.

**Why P1**: Bug relatado.

**Acceptance Criteria**:

1. BG-01: WHEN um transcript tem alguma linha com `sessionKind` "bg" THEN o indexador SHALL marcar a sessão como background.
2. BG-02: The system SHALL excluir da lista de chats da barra lateral as sessões background e as sessões sem nenhum prompt do usuário.
3. BG-03: WHILE um chat sem prompt está aberto numa aba THEN a barra lateral SHALL continuar mostrando esse chat.
4. BG-04: The system SHALL manter as sessões background no painel Sessões do inspetor, com a etiqueta "background".
5. BG-05: WHEN chega um evento de hook com o `IAIDE_PTY_ID` de uma aba e um `session_id` diferente do dela THEN o sistema SHALL trocar a sessão da aba só se o evento for `SessionStart` com `source` "clear" ou "resume".
6. BG-06: WHEN o índice gravado é de uma versão anterior THEN o sistema SHALL reindexar uma vez, marcando as sessões background já existentes.

**Independent Test**: Com um transcript `bg` e um stub sem prompt na pasta do repositório, a worktree principal não lista nenhum dos dois na barra lateral; o painel Sessões lista o `bg` com "background".

---

### P1: Cards de chat maiores ⭐ MVP

**User Story**: Como usuário, quero ver cada chat como um card legível, com o estado à vista, para achar e acompanhar conversas sem abrir cada uma.

**Why P1**: Pedido direto ("quero cards maiores").

**Acceptance Criteria**:

1. CARD-01: The system SHALL mostrar cada chat da barra lateral como um card com o título em até 2 linhas, cortado com reticências depois disso.
2. CARD-02: The system SHALL mostrar, abaixo do título, uma linha com o status e o tempo do chat.
3. CARD-03: WHILE o chat aguarda o usuário o status SHALL ser "Aguardando você" em tom de espera; WHILE tem resposta não lida SHALL ser "Nova resposta" em tom de execução.
4. CARD-04: WHILE o chat está rodando, sem pendência, o status SHALL ser "Rodando · <última ferramenta>", ou "Rodando" sem ferramenta conhecida.
5. CARD-05: WHILE o chat está aberto numa aba e parado, sem pendência, o status SHALL ser "Parado"; WHILE não está aberto em aba e não tem pendência o card SHALL não mostrar status.
6. CARD-06: The system SHALL mostrar como tempo "nova" para chat ainda sem transcript e, nos demais, o tempo relativo da última interação.
7. CARD-07: The system SHALL pintar a borda esquerda do card com a cor do estado (espera, não lida, rodando, parado) e deixá-la transparente para chat sem aba e sem pendência.
8. CARD-08: WHEN o usuário passa o mouse no card THEN o card SHALL mostrar os botões "Fixar no topo"/"Desafixar" e "Apagar conversa" (só para chats indexados), e fixar, apagar, renomear com duplo clique e o menu de contexto SHALL funcionar como hoje.
9. CARD-09: The system SHALL destacar o card do chat da aba ativa da worktree aberta.

**Independent Test**: Num worktree com um chat rodando Edit, um aguardando e um fechado: os cards mostram "Rodando · Edit", "Aguardando você" e nenhum status, cada um com título em até 2 linhas.

---

## Edge Cases

- WHEN o título tem mais de 2 linhas na largura da barra THEN o card SHALL cortá-lo com reticências na 2ª linha. (CARD-01)
- WHEN o chat aguarda o usuário e também está rodando THEN o status SHALL ser "Aguardando você". (CARD-03)
- WHEN o estado vivo é "exited" THEN o card SHALL tratar o chat como parado se a aba ainda existe, ou sem status se não existe. (CARD-05)
- IF um evento `SessionStart` com `source` "startup" chega de outra sessão com o mesmo `IAIDE_PTY_ID` THEN a aba SHALL manter a sessão dela. (BG-05)
- WHEN uma sessão normal tem o registro `agent-name` THEN ela SHALL continuar listada. (BG-01)

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| QC-01 | P1: Novo chat sem demanda | Tasks | Verified |
| QC-02 | P1: Novo chat sem demanda | Tasks | Verified |
| QC-03 | P1: Novo chat sem demanda | Tasks | Verified |
| QC-04 | P1: Novo chat sem demanda | Tasks | Verified |
| QC-05 | P1: Novo chat sem demanda | Tasks | Verified |
| QC-06 | P1: Novo chat sem demanda | Tasks | Verified |
| BG-01 | P1: Sem chats que o usuário não abriu | Tasks | Verified |
| BG-02 | P1: Sem chats que o usuário não abriu | Tasks | Verified |
| BG-03 | P1: Sem chats que o usuário não abriu | Tasks | Verified |
| BG-04 | P1: Sem chats que o usuário não abriu | Tasks | Verified |
| BG-05 | P1: Sem chats que o usuário não abriu | Tasks | Verified |
| BG-06 | P1: Sem chats que o usuário não abriu | Tasks | Verified |
| CARD-01 | P1: Cards de chat maiores | Tasks | Verified |
| CARD-02 | P1: Cards de chat maiores | Tasks | Verified |
| CARD-03 | P1: Cards de chat maiores | Tasks | Verified |
| CARD-04 | P1: Cards de chat maiores | Tasks | Verified |
| CARD-05 | P1: Cards de chat maiores | Tasks | Verified |
| CARD-06 | P1: Cards de chat maiores | Tasks | Verified |
| CARD-07 | P1: Cards de chat maiores | Tasks | Verified |
| CARD-08 | P1: Cards de chat maiores | Tasks | Verified |
| CARD-09 | P1: Cards de chat maiores | Tasks | Verified |

**Coverage:** 21 total, 21 mapped to checks

---

## Sources

- Transcripts reais em `~/.claude/projects` (2026-11-06): 6 com `sessionKind: "bg"`, 2 stubs sem mensagem; `agent-name` presente em 56 sessões normais.
- Pesquisa de referência: Conductor (status no sidebar, faixa colorida de estado), Codex app (indicadores de status por thread), Cursor Agents Window (card com status running/waiting/done e seção "Needs attention").

---

## Success Criteria

- [ ] Abrir um chat num projeto custa um clique.
- [ ] Nenhuma sessão background ou vazia aparece na barra lateral.
- [ ] O estado de cada chat é legível sem passar o mouse.
