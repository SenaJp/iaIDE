# Background Running Specification

**Approved**: 2026-11-28 - user: "está rodando, mas ali está parecendo que está parado. E quando eu clico no olhinho ele não fica listado lá."
**Revised**: 2026-11-28 - user: "se esta em segundo plano esta rodando uai" (texto passa a dizer "Rodando")

## Problem Statement

Um turno termina (`Stop`) deixando um subagente em segundo plano trabalhando por horas. O card mostrava "Parado · 1 em segundo plano" em cinza, e o filtro do olho (`sidebar-running-filter`, RF-02) só conta `running`, `waiting` e `unread`: a conversa sumia da barra mesmo com trabalho em andamento. Ajusta WR-18 (`waiting-reason`) no caso `idle`.

## Goals

- [ ] Conversa com trabalho em segundo plano não parece parada.
- [ ] Filtro do olho lista essa conversa.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Detectar fim de tarefa Bash em segundo plano sem novo turno | Nenhum hook avisa; o próximo `Stop` corrige a contagem (já fora de escopo em `waiting-reason`) |
| Mudar "Aguardando…" e "Nova resposta" com segundo plano | Continuam com o sufixo " · N em segundo plano" (WR-18) |

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Texto do card `idle` com N > 0 em segundo plano | "Rodando · N em segundo plano", tom verde (`run`) | Usuário: "se esta em segundo plano esta rodando"; substitui a decisão de `waiting-reason` de não dizer "Rodando" após o turno | y |
| Filtro do olho | `idle` com N > 0 em segundo plano conta como em execução | Relato do usuário | y |
| Linha da worktree | Mostra o mesmo texto e a faixa verde; perde só para `waiting`/`running` | Mesma regra em toda vista | n |

**Open questions:** none.

## User Stories

### P1: Segundo plano conta como em execução ⭐ MVP

**Acceptance Criteria**:

1. BGR-01: WHILE uma sessão está `idle` com N > 0 ids em segundo plano THEN o filtro do olho SHALL tratá-la como em execução (lista o chat, sua worktree e seu projeto).
2. BGR-02: WHILE uma sessão está `idle` com N > 0 ids em segundo plano THEN o card, a linha da worktree, o detalhe e a visão geral SHALL mostrar "Rodando · N em segundo plano" no tom verde, em vez de "Parado · N em segundo plano".

**Independent Test**: Pedir um subagente em segundo plano com `sleep 60`, deixar o turno acabar e ver o chat: "Rodando · 1 em segundo plano" verde; ligar o olho: o chat continua listado.

## Requirement Traceability

| Requirement ID | Story | Check | Status |
| -------------- | ----- | ----- | ------ |
| BGR-01 | P1 AC1 | C1 | Verified |
| BGR-02 | P1 AC2 | C2 | Verified |
