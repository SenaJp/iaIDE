# Sidebar Running Filter Specification

**Approved**: 2026-11-25 - user: "approved your plan" (ExitPlanMode; respostas: "Rodando + aguardando + nova resposta", "Esconder worktrees vazias", "Sim, salvar nas Preferências")

## Problem Statement

A barra lateral lista, por worktree, os chats abertos, fixados, pendentes e os recentes da worktree em foco. Com vários projetos o painel fica cheio de chats antigos e atrapalha achar os que estão trabalhando agora. Um botão de olho ao lado de "Adicionar projeto" alterna a lista para mostrar só os chats em execução.

## Goals

- [ ] Um clique no olho deixa na barra lateral só os chats em execução, com suas worktrees e projetos.
- [ ] O filtro continua ligado depois de reiniciar o app.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Filtro por projeto ou por worktree | Pedido é um botão global ao lado de "Projetos" |
| Filtrar o painel de sessões do inspector | Pedido é sobre a barra lateral |
| Botão "Recolher tudo" (spec `sidebar-collapse`) | Outra feature; o cabeçalho comporta os dois botões |
| Atalho de teclado | Não pedido |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| O que é "em execução" | `running`, `waiting` (Aguardando você) e `unread` (Nova resposta não vista) | Escolha do usuário: "Rodando + aguardando + nova resposta" | y |
| Worktrees e projetos sem chat em execução | Somem enquanto o filtro está ligado | Escolha do usuário: "Esconder worktrees vazias" | y |
| Persistência | Campo `sidebarRunningOnly` em `Preferences`, padrão `false` | Escolha do usuário: "Sim, salvar nas Preferências"; mesmo padrão de `showInspector` | y |
| Chats fixados ou abas abertas paradas | Somem com o filtro ligado | "somente os chats que estão sendo executados" | y |
| Chat em execução fora dos 6 da consulta da barra | Entra na lista com o título do índice se houver, senão "Conversa em andamento" | Um chat em execução nunca pode sumir com o filtro ligado | y |
| Nada em execução | Texto "Nenhum chat em execução" na lista de projetos | Barra vazia sem explicação parece erro | y |
| Worktree em foco e aba na tela | Continuam listadas com o filtro ligado enquanto estão na tela, mesmo sem chat em execução | Achado do Verifier; usuário escolheu "Manter a worktree em foco (Recomendado)" em 2026-11-25 | y |
| Chat em worktree aninhada no repo (`.claude/worktrees/x`) | Pertence só à worktree mais interna que contém seu cwd | Achado do Verifier; usuário escolheu "Sim, só na worktree mais específica (Recomendado)" em 2026-11-25 | y |
| Projeto recolhido | Continua recolhido; filtro e expansão são independentes | Nada no pedido liga os dois | y |
| Ícone | `Eye` do lucide, destacado (`text-run`) quando ligado | Pedido: "botãozinho com um olhinho" | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Mostrar só chats em execução ⭐ MVP

**User Story**: Como usuário com muitos chats antigos, quero ver na barra lateral só os chats que estão executando para usar o painel sem poluição.

**Why P1**: É o pedido inteiro.

**Acceptance Criteria**:

1. RF-01: The system SHALL mostrar no cabeçalho "Projetos" um botão de olho antes de "Adicionar projeto", com rótulo "Mostrar só chats em execução" quando desligado e "Mostrar todos os chats" quando ligado, e `aria-pressed` igual ao estado.
2. RF-02: The system SHALL considerar um chat em execução quando seu estado ao vivo é `running` ou `waiting`, ou quando é `idle` após um `Stop` mais novo que a última vez que foi visto; `idle` visto, `exited` ou sem estado ao vivo SHALL não contar.
3. RF-03: WHILE o filtro está ligado a lista de chats de uma worktree SHALL conter só chats em execução, estejam ou não fixados, abertos ou na worktree em foco, na mesma ordem de hoje (aguardando, nova resposta, fixados, mais recentes).
4. RF-04: WHILE o filtro está ligado e um chat em execução dentro da worktree não veio na consulta da barra lateral THEN a lista SHALL incluí-lo com o título "Conversa em andamento".
5. RF-05: WHILE o filtro está ligado uma worktree sem chat em execução SHALL sumir, e um projeto cujas worktrees não têm chat em execução SHALL sumir.
6. RF-06: WHILE o filtro está ligado e nenhum projeto tem chat em execução THEN a barra SHALL mostrar "Nenhum chat em execução".
7. RF-07: WHEN o usuário clica no olho THEN o sistema SHALL gravar `sidebarRunningOnly` invertido nas preferências; preferências gravadas sem o campo SHALL valer `false`.
8. RF-08: WHILE o filtro está desligado a barra lateral SHALL listar chats, worktrees e projetos exatamente como antes desta feature.
9. RF-09: WHILE o filtro está ligado a worktree aberta na tela, seu projeto e o chat da aba ativa dela SHALL continuar listados, mesmo sem chat em execução, e "Nenhum chat em execução" SHALL não aparecer.
10. RF-10: The system SHALL atribuir cada chat em execução só à worktree listada mais interna que contém seu cwd, para listá-lo e para manter worktrees e projetos visíveis com o filtro ligado.

**Independent Test**: Dois projetos, um com chat rodando e outro só com chats antigos. Ligar o olho: só o projeto, a worktree e o chat rodando aparecem. Reiniciar: continua filtrado. Desligar: tudo volta.

---

## Edge Cases

- WHEN o estado ao vivo está numa subpasta da worktree (`/r/src`) THEN o chat SHALL contar para a worktree `/r`. (RF-05)
- WHEN o estado ao vivo está em `/r2` THEN SHALL não contar para a worktree `/r`. (RF-05)
- WHEN uma aba aberta está parada (`idle` visto) THEN SHALL sumir com o filtro ligado. (RF-03)
- WHEN o chat em execução fora da consulta já é uma aba aberta THEN SHALL aparecer uma vez só. (RF-04)

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| RF-01 | P1 | Tasks | Pending |
| RF-02 | P1 | Tasks | Pending |
| RF-03 | P1 | Tasks | Pending |
| RF-04 | P1 | Tasks | Pending |
| RF-05 | P1 | Tasks | Pending |
| RF-06 | P1 | Tasks | Pending |
| RF-07 | P1 | Tasks | Pending |
| RF-08 | P1 | Tasks | Pending |
| RF-09 | P1 | Verification | Pending |
| RF-10 | P1 | Verification | Pending |

**Coverage:** 10 total, 10 mapped to checks

---

## Success Criteria

- [ ] Com o olho ligado a barra mostra só chats em execução em um clique.
- [ ] Estado do olho sobrevive a reiniciar o app.
