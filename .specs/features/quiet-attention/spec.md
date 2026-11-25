# Quiet Attention Specification

**Approved**: 2026-11-25 - user: "Aprovo tudo"

## Problem Statement

Dois incômodos no uso diário. Primeiro: a cada fim de turno chega a notificação "Claude terminou o turno" (toast, central, banner do sistema e som). O pedido: "eu só quero que apareça quando realmente tiver uma interação comigo. Foda-se, terminou o turno." Segundo: quando o Claude faz uma pergunta com `AskUserQuestion`, a barra lateral mostra "Rodando · AskUserQuestion" em azul, como se ele estivesse trabalhando. O pedido: "quando tá esperando uma resposta minha, tá aparecendo texto em inglês aqui [...] eu preciso que fique com a cor diferente" ("Aparece askuserquestion"). A causa: o Claude Code não dispara o hook `Notification` para essa ferramenta, só `PreToolUse`, e `stateFor` (`src/main/services/hookBridge.ts`) mapeia `PreToolUse` para `running`.

## Goals

- [ ] Nenhuma notificação de fim de turno, por nenhum canal.
- [ ] Pergunta ou plano esperando o usuário aparece como "Aguardando você", em âmbar, em português.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Marcador "Nova resposta" na lista de conversas | É estado da conversa na barra lateral, não notificação; o pedido fala da notificação |
| Notificações de permissão (`Notification`) | São "interação comigo"; ficam como estão |
| Traduzir nomes de ferramenta em "Rodando · <ferramenta>" | Só o estado de espera foi pedido |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Onde aparece o texto em inglês | Lista de conversas / barra lateral | Usuário: "Lista de conversas/sidebar"; "Aparece askuserquestion" | y |
| Tradução + cor | Estado vira "Aguardando você" (texto existente) com o tom âmbar `wait` | Usuário: "Sim, traduzir + cor (Recommended)" | y |
| Ferramentas que esperam o usuário | `AskUserQuestion` e `ExitPlanMode` | As duas param o turno até o usuário responder; mesmo sintoma | y |
| Fim do turno | Remover a notificação de fim de turno por inteiro: o toggle "Quando o Claude terminar o turno", o som "Quando terminar o turno" e a preferência `onStop` saem | Usuário: "não quero que apareça isso" | y |
| Pergunta via `AskUserQuestion` notifica? | Sim, como uma notificação de atenção ("Claude tem uma pergunta para você" / "Claude quer aprovar um plano"), pelos mesmos canais das de permissão | Usuário: "só quero que apareça quando realmente tiver uma interação comigo" - pergunta é interação | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Sem notificação de fim de turno ⭐ MVP

**User Story**: Como usuário do iaIDE, não quero ser interrompido quando o Claude só terminou o turno.

**Acceptance Criteria**:

1. WHEN o hook `Stop` chega THEN o sistema SHALL não criar toast, item na central, notificação do sistema, salto do Dock nem som.
2. The system SHALL não oferecer em Preferências o toggle "Quando o Claude terminar o turno" nem a escolha de som "Quando terminar o turno".
3. WHEN o hook `Notification` de permissão chega THEN o sistema SHALL seguir notificando como antes.

**Independent Test**: Terminar um turno com o app em segundo plano: nada aparece. Pedir uma permissão: a notificação aparece.

### P1: Pergunta do Claude aparece como espera ⭐ MVP

**User Story**: Como usuário, quero ver em português e em âmbar quando o Claude me fez uma pergunta ou quer aprovar um plano.

**Acceptance Criteria**:

1. WHEN o hook `PreToolUse` chega com a ferramenta `AskUserQuestion` ou `ExitPlanMode` THEN o sistema SHALL pôr a sessão no estado `waiting`.
2. WHEN o hook `PreToolUse` chega com qualquer outra ferramenta THEN o sistema SHALL pôr a sessão em `running`, como antes.
3. WHEN o hook `PostToolUse` dessas ferramentas chega (o usuário respondeu) THEN o sistema SHALL pôr a sessão em `running`.
4. WHILE a sessão está `waiting` por uma dessas ferramentas a conversa na barra lateral SHALL mostrar "Aguardando você" no tom `wait` (âmbar), nunca o nome da ferramenta.
5. WHEN o hook `PreToolUse` de `AskUserQuestion` chega THEN o sistema SHALL emitir uma notificação de atenção com o texto "Claude tem uma pergunta para você".
6. WHEN o hook `PreToolUse` de `ExitPlanMode` chega THEN o sistema SHALL emitir uma notificação de atenção com o texto "Claude quer aprovar um plano".

**Independent Test**: Fazer o Claude chamar `AskUserQuestion`: a conversa na barra lateral fica âmbar com "Aguardando você"; responder: volta a "Rodando".


### P1: Dock conta só o que espera o usuário ⭐ MVP

**User Story**: Como usuário, quero que o número no ícone do Dock só apareça quando o Claude precisa de mim.

**Acceptance Criteria**:

1. WHERE `dockBadge` está ligado o ícone do Dock SHALL mostrar o número de conversas aguardando o usuário, sem contar as com "Nova resposta".

**Independent Test**: Terminar um turno com o app em segundo plano: o Dock não ganha número. Pedir uma permissão: o Dock mostra 1.

---

## Edge Cases

- IF um `idle_prompt` chega durante a espera de uma pergunta THEN o sistema SHALL manter `waiting`.
- WHEN o usuário responde a pergunta (`PostToolUse` de `AskUserQuestion` ou `ExitPlanMode`) THEN a barra lateral SHALL mostrar "Rodando" sem o nome da ferramenta até a próxima ferramenta.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| QA-01 | P1: Sem notificação de fim de turno | Execute | Verified |
| QA-02 | P1: Pergunta do Claude aparece como espera | Execute | Verified |
| QA-03 | P1: Dock conta só o que espera o usuário | Execute | Verified |

---

## Sources

- Pedido do usuário no chat de 2026-11-25 e respostas: "Lista de conversas/sidebar", "Sim, traduzir + cor (Recommended)", "Aparece askuserquestion".
- Substitui o aviso de fim de turno de `.specs/features/attention` (gatilho `onStop`, som "Quando terminar o turno", toast de 6 s); o marcador "Nova resposta" continua.

---

## Success Criteria

- [ ] Zero notificações de fim de turno numa sessão de trabalho.
- [ ] Toda pergunta do Claude aparece em âmbar na barra lateral.

---

## Checks

**Mutations**: 3
**Build**: `npm run typecheck`; `npm run build`

**C1** - A `Stop` hook announces nothing, so no channel fires (QA-01, AC 1)
Proof: `npx vitest run tests/attention.test.ts -t "a finished turn announces nothing"`

**C2** - Preferências has no "Quando o Claude terminar o turno" toggle nor "Quando terminar o turno" sound (QA-01, AC 2)
Proof: walk - Preferências › Notificações: "Quando avisar" lists only the permission/answer toggle; "Sons" lists only "Quando aguardar interação"

**C3** - A permission `Notification` still announces attention (QA-01, AC 3)
Proof: `npx vitest run tests/attention.test.ts -t "idle reminder announces nothing"`

**C4** - `PreToolUse` of `AskUserQuestion` or `ExitPlanMode` puts the session in `waiting` (QA-02, AC 1)
Proof: `npx vitest run tests/hook-bridge.test.ts -t "question tools wait for the user"`

**C5** - `PreToolUse` of any other tool keeps `running` (QA-02, AC 2)
Proof: `npx vitest run tests/hook-bridge.test.ts -t "other tools keep running"`

**C6** - `PostToolUse` of a question tool resumes `running` (QA-02, AC 3)
Proof: `npx vitest run tests/hook-bridge.test.ts -t "answering the question resumes running"`

**C7** - A waiting question shows "Aguardando você" in the `wait` tone, never the tool name (QA-02, AC 4)
Proof: `npx vitest run tests/quiet-attention.test.ts -t "question shows Aguardando você in amber"`

**C8** - `AskUserQuestion` announces attention with "Claude tem uma pergunta para você" (QA-02, AC 5)
Proof: `npx vitest run tests/attention.test.ts -t "question notification texts"`

**C9** - `ExitPlanMode` announces attention with "Claude quer aprovar um plano" (QA-02, AC 6)
Proof: `npx vitest run tests/attention.test.ts -t "question tools announce attention"`

**C10** - `idle_prompt` during a question keeps `waiting` (edge cases)
Proof: `npx vitest run tests/hook-bridge.test.ts -t "idle_prompt keeps a question waiting"`

**C12** - After an answered question the sidebar shows "Rodando" with no tool name (edge cases)
Proof: `npx vitest run tests/hook-bridge.test.ts -t "answered question leaves no tool name"`

**C13** - The Dock number counts waiting chats only, never unread ones (QA-03, AC 1)
Proof: `npx vitest run tests/attention.test.ts -t "badge counts waiting only"`

**C11** - Older profiles lose `onStop` and the finished-turn sound and keep the rest (QA-01, AC 2)
Proof: `npx vitest run tests/sounds.test.ts -t "old prefs get the new fields and keep saved values"`

## Handoff

**Settled mid-build:** 2026-11-25 - user chose "Só aguardando (Recomendado)": the Dock number counts waiting chats only (QA-03, verification finding). 2026-11-25 - user: "finaliza essa da quiet attention" - the session that started it left only imports and four `stateFor` tests; this one took over and rebased the worktree on `main` (180bf47).
**Dispatched:** Verifier over `180bf47..HEAD` after `docs(quiet-attention): record proofs`
**Walked:** 2026-11-25, built app from this worktree (`ELECTRON_RENDERER_URL` unset, `IAIDE_USER_DATA=/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/a1bd6b95-44a6-4a2c-8c58-85ebe0e7aa1b/scratchpad/qa-walk/profile`, `IAIDE_DRIVER` posting real hook payloads to the bridge URL from `hook-settings.json`, cwd = this worktree). Preferências › Notificações: no "Quando o Claude terminar o turno" toggle, no "Quando terminar o turno" sound; "Quando o Claude pedir permissão ou resposta" and "Quando aguardar interação" present. UserPromptSubmit -> strip "Rodando". PreToolUse AskUserQuestion -> state waiting, strip "Aguardando você" in amber, toast + center "Claude tem uma pergunta para você" (`/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/a1bd6b95-44a6-4a2c-8c58-85ebe0e7aa1b/scratchpad/qa-walk/02-question.png`). idle_prompt -> still waiting. PostToolUse AskUserQuestion -> "Rodando" with no tool name. PreToolUse Bash -> "Bash". Stop -> idle, no new toast or center item (`03-stop.png`). PreToolUse ExitPlanMode -> waiting, "Claude quer aprovar um plano". Permission Notification -> toast "Claude needs your permission to use Bash".
