# Auto Cleanup Specification

**Approved**: 2026-11-27 - user: "Toda vez que eu abrir o app, a primeira vez, verifica os chats velhos para você sair limpando, baseado no tempo que eu configurei nas preferências" (pedido direto; escopo escolhido: "Chats e worktrees (Recomendado)")

## Problem Statement

A limpeza de conversas e worktrees antigas (`old-cleanup`) só roda quando o usuário clica na lixeira do cabeçalho, então a barra lateral acumula chats de semanas atrás. O pedido: "Toda vez que eu abrir o app, a primeira vez, verifica os chats velhos para você sair limpando, baseado no tempo que eu configurei nas preferências."

## Goals

- [ ] Ao abrir o app, sem nenhum clique, saem as conversas e worktrees paradas há mais de `cleanupDays` dias, com as mesmas regras e proteções da lixeira do cabeçalho.
- [ ] O usuário sabe o que saiu por um item na central de notificações.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Limpeza periódica com o app aberto | Pedido é "a primeira vez" que abre |
| Regras novas do que sai | Reusa `old-cleanup` inteiro (fixados, aguardando, não lidos e abas ficam; worktree só sai integrada e sem trabalho não salvo) |
| Aviso por worktree mantida com trabalho não salvo | Na limpeza automática repetiria a cada abertura; entra só como contagem no resumo |
| Prévia/confirmação antes de limpar | Pedido é automático; a lixeira manual continua com prévia |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| O que sai | Conversas e worktrees, pela mesma limpeza da lixeira do cabeçalho | Usuário: "Chats e worktrees (Recomendado)" | y |
| "A primeira vez que abrir" | Uma vez por execução do app (processo); recarregar a janela ou reabrir a janela no macOS sem sair do app não repete | Pedido: "a primeira vez" | y |
| Quando roda | Depois que a reindexação inicial dos transcripts termina | Chat usado fora do app enquanto ele estava fechado precisa ter a data atual antes de ser julgado | y |
| Liga/desliga | Preferência `autoCleanup`, ligada por padrão, em Preferências › Limpeza | Pedido é que rode sempre; o usuário pode desligar | y |
| Conversas aguardando / não lidas | As que o processo main conhece pelo estado ao vivo dos hooks ficam | Mesma proteção da lixeira; na abertura não há abas | y |
| Aviso | Um item "Limpeza automática" na central quando algo saiu; nada quando nada saiu | Rota padrão dos itens de limpeza (`cleanup` = só central) | y |

**Open questions:** none - all resolved or logged above.

Implicit-requirement sweep: **state** — once-per-launch flag (AC 1.2); **failure** — a failed cleanup is logged and the app starts normally (edge case); **concurrency** — runs in the same queue as the worktree sweep; remaining dimensions N/A for this scope (local only).

---

## User Stories

### P1: Limpeza ao abrir o app ⭐ MVP

**User Story**: Como usuário do iaIDE, quero que as conversas e worktrees velhas sumam sozinhas ao abrir o app, para a barra lateral ficar só com o que importa.

**Why P1**: É o pedido.

**Acceptance Criteria**:

1. WHEN o app abre e a reindexação inicial termina, WHERE `autoCleanup` está ligado, THEN o sistema SHALL executar a limpeza de conversas e worktrees antigas com `cleanupDays` dias, sem abas abertas e poupando as conversas aguardando ou não lidas conhecidas.
2. WHILE o app continua aberto o sistema SHALL não executar a limpeza automática de novo, mesmo que a janela recarregue ou reabra.
3. WHERE `autoCleanup` está desligado o sistema SHALL não limpar nada ao abrir.
4. The system SHALL usar por padrão `autoCleanup` ligado.
5. WHEN a limpeza automática remove ao menos uma conversa ou worktree THEN o sistema SHALL colocar na central um item "Limpeza automática" cujo texto diz quantas conversas foram para a Lixeira, quantas worktrees foram removidas e o limite de dias.
6. WHEN a limpeza automática manteve worktrees com trabalho não salvo THEN o texto do item SHALL dizer quantas ficaram por isso.
7. WHEN a limpeza automática não remove nada THEN o sistema SHALL não criar item na central.
8. WHEN o usuário alterna "Limpar automaticamente ao abrir o app" em Preferências › Limpeza THEN o sistema SHALL salvar `autoCleanup` com o novo valor.

**Independent Test**: Com um chat parado há mais dias que o limite, fechar e abrir o app: o chat some da barra lateral e a central mostra "Limpeza automática".

---

## Edge Cases

- IF a limpeza automática falhar THEN o sistema SHALL registrar o erro no log e seguir com o app funcionando, sem item na central.
- IF o valor salvo de `autoCleanup` não for booleano THEN o sistema SHALL usar ligado.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| AUTO-01 | P1: Limpeza ao abrir o app | Tasks | Verified |

**Coverage:** 1 total, 1 mapped to tasks, 0 unmapped

---

## Sources

- Pedido do usuário em 2026-11-27 e resposta "Chats e worktrees (Recomendado)".
- `.specs/features/old-cleanup/spec.md` — regras da limpeza reaproveitadas.

---

## Success Criteria

- [ ] Abrir o app com chats de semanas atrás deixa a barra lateral só com os recentes, sem cliques.
