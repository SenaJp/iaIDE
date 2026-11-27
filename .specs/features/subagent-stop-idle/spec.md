# SubagentStop Idle Specification

**Approved**: 2026-11-27 - user: "olha so esse bug [...] ja finalizou mas fica rodando..."

## Problem Statement

Conversas terminadas ficam na barra lateral como "Rodando · Bash" para sempre. Os transcripts mostram o `Stop` hook rodando sem erro no fim do turno. Capturando os hooks de um `claude` interativo (2.1.303) contra um servidor local, a ordem real é `PreToolUse → PostToolUse → Stop → SubagentStop`: uns 3,6 s depois do `Stop` chega um `SubagentStop` sem subagente nenhum (é o agente forked que gera a sugestão de prompt). `stateFor` (`src/main/services/hookBridge.ts`) mapeava `SubagentStop` para `running`, e nenhum `Stop` vem depois. De quebra, `lastEvent` virava `SubagentStop`, o que apagava "Nova resposta" (que exige `lastEvent === 'Stop'`).

## Goals

- [ ] Turno terminado fica parado, nunca volta a "Rodando" sozinho.
- [ ] "Nova resposta" sobrevive ao `SubagentStop` tardio.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Interrupção com Esc (sem `Stop` hook) | Outro sintoma; não é o caso relatado |
| Sessões já presas na app aberta | Corrigem no próximo evento da sessão ou ao reabrir a app |

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| O que `SubagentStop` faz | Nada: mantém estado, `lastEvent` e `at`, como o `idle_prompt` | Dentro do turno a sessão já está `running` (`UserPromptSubmit`/`PreToolUse`); fora dele é o agente da sugestão | y (reproduzido) |

**Open questions:** none.

## User Stories

### P1: Turno terminado fica parado ⭐ MVP

**Acceptance Criteria**:

1. WHEN o hook `SubagentStop` chega THEN o sistema SHALL manter o estado anterior da sessão (`idle` se não houver).
2. WHEN o hook `SubagentStop` chega depois de um `Stop` THEN o sistema SHALL manter `lastEvent` e `at` do `Stop`, para a conversa seguir com "Nova resposta".

**Independent Test**: Numa aba do iaIDE pedir ao Claude para rodar um Bash e responder; esperar uns segundos: a conversa mostra "Nova resposta"/"Parado", não "Rodando · Bash".

## Requirement Traceability

| Requirement ID | Story | Check | Status |
| -------------- | ----- | ----- | ------ |
| SSI-01 | P1 AC1 | C1 | Verified |
| SSI-02 | P1 AC2 | C2 | Verified |
