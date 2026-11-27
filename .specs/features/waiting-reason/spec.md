# Waiting Reason Specification

**Approved**: 2026-11-27 - user: "sim"

## Problem Statement

O usuário: "às vezes tá mostrando que tá rodando [...] mas já tá esperando uma confirmação de algum spec [...] eu preciso que esse texto ali seja mais inteligente, e se tiver me aguardando, fica com uma cor diferente. Mesmo que ele não está aguardando uma resposta daquelas múltiplas questões [...] eu preciso saber se ele está esperando a aprovação de um spec."

Duas causas, as duas reproduzidas capturando os hooks do `claude` 2.1.303 (`claude -p` com hooks que gravam o stdin):

1. Quando o Claude termina o turno pedindo algo em texto ("Aprova o spec?"), só chega `Stop`. `stateFor` (`src/main/services/hookBridge.ts`) põe `idle`: a barra mostra "Nova resposta" em azul ou "Parado", nunca âmbar. O payload do `Stop` traz o texto final em `last_assistant_message`, que hoje é ignorado.
2. Um subagente em segundo plano continua chamando ferramentas depois do `Stop`. Esses `PreToolUse`/`PostToolUse` chegam com o mesmo `session_id` e um campo `agent_id`; `stateFor` os trata como o turno principal e a conversa volta a "Rodando · Bash". O `Stop` traz `background_tasks` (`[{ id, type, status: 'running', ... }]`) e o `SubagentStop` do subagente traz o `agent_id` dele.

## Goals

- [ ] Turno que termina pedindo aprovação ou fazendo pergunta aparece em âmbar, com o motivo em português.
- [ ] Trabalho em segundo plano depois do fim do turno nunca mostra "Rodando"; mostra quantas tarefas seguem em segundo plano.
- [ ] Toda espera mostra um texto específico ("Aprovar spec", "Permissão · Bash"...) em vez de "Aguardando você" genérico.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Interrupção com Esc (sem `Stop`) | Outro sintoma; não relatado |
| Traduzir nomes de ferramenta em "Rodando · <ferramenta>" | O pedido é sobre a espera; "Rodando · Bash" fica |
| Classificar o texto com um modelo (LLM) | Regra local, determinística e testável basta para "aprova?" e "?" |
| Sessões abertas fora do iaIDE | Os hooks só vão nas sessões que o iaIDE lança |
| Atualizar a contagem de segundo plano quando uma tarefa Bash em segundo plano termina sem novo turno | Nenhum hook avisa o fim dela; o próximo `Stop` corrige a contagem |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| O que conta como espera por texto | Pedido de aprovação ou última frase com `?`, inclusive ofertas ("Quer que eu faça X?") | Usuário: "Aprovação + qualquer pergunta (Recomendado)" | y |
| Espera por texto notifica | Sim, como as perguntas: toast, central, sistema, Dock, som, pelos mesmos toggles | Usuário: "Sim, notifica (Recomendado)" | y |
| Texto da espera | Específico por motivo: "Aprovar spec", "Aprovar tasks", "Aprovar plano", "Pergunta pra você", "Permissão · Bash", "Aguardando resposta" | Usuário: "Específico por motivo (Recomendado)" | y |
| Segundo plano após o turno | Estado do turno + " · N em segundo plano"; nunca "Rodando" | Usuário: "Estado do turno + 'N em segundo plano' (Recomendado)" | y |
| Qual trecho do texto é lido | O último parágrafo depois de tirar blocos de código cercados (```` ``` ````) | A pergunta ou pedido fica no fim; código citado não é pergunta | y (agente; segue a escolha "qualquer pergunta") |
| Palavras de aprovação | `aprov`, `approv`, `confirm`, "posso/podemos seguir/prosseguir/continuar/começar/implementar", "sigo?", "go ahead", "proceed" | Formas comuns em pt-BR e inglês que o Claude usa para pedir aprovação | y (agente) |
| Aprovação só relatada ("Spec aprovado e mergeado.") | Não é espera: a palavra de aprovação só conta com um pedido no parágrafo (`?` ou "aguardo", "me diz", "me avisa", "seu ok", "teu ok", "let me know") | Ajuste do agente durante o build: sem o pedido, todo relatório de merge ficaria âmbar | y (agente, mid-build) |
| Assunto da aprovação | "spec" → spec; "tasks"/"tarefas" → tasks; "plano"/"plan" → plano; testados nessa ordem; nenhum → aprovação genérica "Aguardando aprovação" | spec/tasks/plano são os três que o fluxo do usuário pede | y (agente) |
| Permissão sem nome de ferramenta | `Notification` cuja mensagem não traz "permission to use <X>" mostra "Aguardando você" | O texto existe e o hook não diz o motivo | y (agente) |
| Turno que o Claude abre sozinho | Um `UserPromptSubmit` com `<task-notification>`, `<agent-message` ou `Another Claude session sent a message:` (hand-back do subagente, visto no segundo walk) não responde a espera; se o turno termina sem pedir nada, a espera anterior volta | Walk de 2026-11-27: o Claude acordou com o fim do subagente, escreveu "Sua aprovação do spec continua pendente." sem `?`, e a conversa caiu para "Parado". Captura confirmou o `UserPromptSubmit` com `<task-notification>` | y (agente, mid-build) |
| Assunto quando uma aprovação é só relatada antes do pedido ("Spec aprovado. Posso seguir para as tasks?") | O assunto vem da frase que faz o pedido → "Aprovar tasks" | Achado do Verifier: o parágrafo todo dava "Aprovar spec", justo o texto que o usuário quer ler certo | y (agente, após o Verifier) |
| Aviso repetido quando a espera volta depois de um turno automático | Não avisa de novo; só a espera nova do próprio turno avisa | Usuário em quiet-attention: "só quero que apareça quando realmente tiver uma interação comigo"; a mesma aprovação já foi avisada | y (agente, após o Verifier) |
| Contagem de segundo plano | Vem de `background_tasks` (só `status: 'running'`) do último `Stop`; o `SubagentStop` de um subagente tira o `agent_id` dele | São os únicos sinais que os hooks dão | y (reproduzido) |
| Evento de subagente sem `Stop` antes | Dentro do turno, `PreToolUse`/`PostToolUse` com `agent_id` seguem pondo `running`, como hoje | O turno principal está trabalhando | y (agente) |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Fim de turno que espera o usuário fica âmbar ⭐ MVP

**User Story**: Como usuário com vários chats, quero ver em âmbar quando o Claude terminou pedindo aprovação ou perguntando algo, mesmo sem `AskUserQuestion`.

**Acceptance Criteria**:

1. WHEN o hook `Stop` chega e o último parágrafo de `last_assistant_message` (sem blocos de código) tem palavra de aprovação e um pedido (`?` no parágrafo, ou "aguardo", "me diz", "me avisa", "seu ok", "teu ok", "let me know") THEN o sistema SHALL pôr a sessão em `waiting` com o motivo de aprovação.
2. WHEN o hook `Stop` chega, sem palavra de aprovação, e alguma linha do último parágrafo termina em `?` (ignorando espaços, `*`, `_`, `` ` ``, `)` e emoji depois dele) THEN o sistema SHALL pôr a sessão em `waiting` com o motivo `answer`.
3. WHEN o hook `Stop` chega sem aprovação nem pergunta no último parágrafo, ou sem `last_assistant_message` THEN o sistema SHALL pôr a sessão em `idle`, como hoje.
4. IF a única pergunta ou palavra de aprovação do texto está dentro de um bloco de código cercado THEN o sistema SHALL não contá-la.
5. WHEN o motivo é aprovação THEN o sistema SHALL escolher o assunto pela última frase do parágrafo que faz um pedido (`?` ou as palavras de pedido) e cita um assunto, e só sem nenhuma pelo parágrafo todo: `spec` se contém "spec", senão `tasks` se contém "tasks" ou "tarefas", senão `plan` se contém "plano" ou "plan", senão `approval`.
6. WHEN o hook `UserPromptSubmit` chega numa sessão em espera por texto THEN o sistema SHALL pôr a sessão em `running` e limpar o motivo.
7. WHEN o hook `UserPromptSubmit` chega com `prompt` começando em `<task-notification>`, `<agent-message` ou `Another Claude session sent a message:` (o Claude acordou com o fim ou a mensagem de uma tarefa em segundo plano, não o usuário) e o `Stop` seguinte não traz espera própria THEN o sistema SHALL voltar a sessão para `waiting` com o motivo da espera anterior, ainda sem resposta.

**Independent Test**: Pedir ao Claude que termine com "Aprova o spec?": a conversa fica âmbar com "Aprovar spec" até o usuário responder.

---

### P1: Segundo plano não parece "Rodando" ⭐ MVP

**User Story**: Como usuário, quero que um subagente em segundo plano não esconda que o turno acabou e está me esperando.

**Acceptance Criteria**:

1. WHILE o último evento do turno principal é `Stop`, WHEN chega `PreToolUse` ou `PostToolUse` com `agent_id` THEN o sistema SHALL manter estado, motivo, `lastEvent`, `at` e ferramenta da sessão.
2. WHILE a sessão está `running` sem `Stop` depois do último `UserPromptSubmit`, WHEN chega `PreToolUse` com `agent_id` THEN o sistema SHALL manter `running`, como hoje.
3. WHEN o hook `Stop` chega THEN o sistema SHALL guardar os ids de `background_tasks` com `status` `running`.
4. WHEN o hook `SubagentStop` chega com `agent_id` THEN o sistema SHALL tirar esse id dos guardados, sem mudar estado, `lastEvent` nem `at`.
5. WHEN o hook `UserPromptSubmit` chega THEN o sistema SHALL manter os ids guardados, pois as tarefas seguem rodando.

**Independent Test**: Pedir um subagente em segundo plano e terminar com "Aprova o spec?": a conversa mostra "Aprovar spec · 1 em segundo plano" em âmbar, não "Rodando · Bash".

---

### P1: Texto específico por motivo ⭐ MVP

**User Story**: Como usuário, quero ler de relance o que o Claude espera de mim.

**Acceptance Criteria**:

1. WHILE a sessão espera aprovação de spec, tasks, plano ou aprovação genérica THEN o sistema SHALL mostrar "Aprovar spec", "Aprovar tasks", "Aprovar plano" ou "Aguardando aprovação", respectivamente.
2. WHILE a sessão espera por uma pergunta em texto THEN o sistema SHALL mostrar "Aguardando resposta".
3. WHEN chega `PreToolUse` de `AskUserQuestion` THEN o sistema SHALL mostrar "Pergunta pra você".
4. WHEN chega `PreToolUse` de `ExitPlanMode` THEN o sistema SHALL mostrar "Aprovar plano".
5. WHEN chega `Notification` (não `idle_prompt`) cuja mensagem contém "permission to use <Ferramenta>" THEN o sistema SHALL mostrar "Permissão · <Ferramenta>".
6. WHEN chega `Notification` (não `idle_prompt`) sem "permission to use" THEN o sistema SHALL mostrar "Aguardando você".
7. WHILE há N > 0 ids em segundo plano guardados e a sessão não está `running` THEN o sistema SHALL acrescentar " · N em segundo plano" ao texto do estado ("Parado · 1 em segundo plano", "Aprovar spec · 2 em segundo plano", "Nova resposta · 1 em segundo plano").
8. The system SHALL usar o mesmo texto no card da conversa, na linha da worktree, na visão geral e no detalhe da sessão.
9. WHILE a sessão está em qualquer espera THEN o texto SHALL usar o tom âmbar `wait`; `running` e "Nova resposta" seguem em `run`.

**Independent Test**: Uma permissão de Bash mostra "Permissão · Bash" em âmbar no card e na linha da worktree.

---

### P1: Espera por texto notifica ⭐ MVP

**User Story**: Como usuário em outro chat ou app, quero ser chamado quando o Claude me pede aprovação em texto.

**Acceptance Criteria**:

1. WHEN o hook `Stop` põe a sessão em espera pelo texto do próprio turno THEN o sistema SHALL emitir um aviso de atenção pelos mesmos canais e toggles das perguntas.
2. WHEN o aviso é de aprovação THEN o corpo SHALL ser "Claude quer aprovar o spec", "Claude quer aprovar as tasks", "Claude quer aprovar um plano" ou "Claude aguarda sua aprovação", conforme o assunto.
3. WHEN o aviso é de pergunta em texto THEN o corpo SHALL ser "Claude tem uma pergunta para você".
4. WHEN o hook `Stop` deixa a sessão `idle` THEN o sistema SHALL não emitir aviso, como hoje.
5. WHEN o hook `Stop` só mantém a espera de um turno anterior (WR-27) THEN o sistema SHALL não emitir aviso de novo.

**Independent Test**: Com o app em segundo plano, um turno que termina em "Posso seguir?" dispara a notificação "Claude aguarda sua aprovação".

---

## Edge Cases

- IF o último parágrafo só relata uma aprovação, sem pedido THEN o sistema SHALL não contá-lo como espera de aprovação (coberto por WR-01).
- IF `last_assistant_message` não vem (CLI antigo) THEN o sistema SHALL tratar o `Stop` como hoje (`idle`).
- IF `background_tasks` não vem ou não é lista THEN o sistema SHALL guardar nenhum id.
- WHEN chega `SessionEnd`, ou `SessionStart` com `source` diferente de `compact` THEN o sistema SHALL esquecer os ids em segundo plano e a espera ainda sem resposta, pois morreram com o processo.
- WHEN o texto termina com um bloco de código depois da pergunta THEN o sistema SHALL ler o último parágrafo fora do código.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| WR-01 | P1 Fim de turno AC1 | Tasks | Verified |
| WR-02 | P1 Fim de turno AC2 | Tasks | Verified |
| WR-03 | P1 Fim de turno AC3 | Tasks | Verified |
| WR-04 | P1 Fim de turno AC4 | Tasks | Verified |
| WR-05 | P1 Fim de turno AC5 | Tasks | Verified |
| WR-06 | P1 Fim de turno AC6 | Tasks | Verified |
| WR-07 | P1 Segundo plano AC1 | Tasks | Verified |
| WR-08 | P1 Segundo plano AC2 | Tasks | Verified |
| WR-09 | P1 Segundo plano AC3 | Tasks | Verified |
| WR-10 | P1 Segundo plano AC4 | Tasks | Verified |
| WR-11 | P1 Segundo plano AC5 | Tasks | Verified |
| WR-12 | P1 Texto AC1 | Tasks | Verified |
| WR-13 | P1 Texto AC2 | Tasks | Verified |
| WR-14 | P1 Texto AC3 | Tasks | Verified |
| WR-15 | P1 Texto AC4 | Tasks | Verified |
| WR-16 | P1 Texto AC5 | Tasks | Verified |
| WR-17 | P1 Texto AC6 | Tasks | Verified |
| WR-18 | P1 Texto AC7 | Tasks | Verified |
| WR-19 | P1 Texto AC8 | Tasks | Verified |
| WR-20 | P1 Texto AC9 | Tasks | Verified |
| WR-21 | P1 Notifica AC1 | Tasks | Verified |
| WR-22 | P1 Notifica AC2 | Tasks | Verified |
| WR-23 | P1 Notifica AC3 | Tasks | Verified |
| WR-24 | P1 Notifica AC4 | Tasks | Verified |
| WR-25 | Edge: sem `last_assistant_message` | Tasks | Verified |
| WR-26 | Edge: sem `background_tasks` | Tasks | Verified |
| WR-27 | P1 Fim de turno AC7 (achado no walk) | Tasks | Verified |
| WR-28 | Edge: `SessionEnd`/`SessionStart` zeram segundo plano e espera (achado do Verifier) | Tasks | Verified |
| WR-29 | P1 Notifica AC5 (achado do Verifier) | Tasks | Verified |

**Coverage:** 29 total, 29 mapped to checks, 0 unmapped

## Sources

- Captura de hooks do `claude` 2.1.303 (2026-11-27): `Stop` com `last_assistant_message` e `background_tasks`; `PreToolUse` e `SubagentStop` de subagente com `agent_id`/`agent_type`.

## Success Criteria

- [ ] Turno que termina com "Aprova o spec?" aparece âmbar "Aprovar spec" em todas as vistas.
- [ ] Nenhum subagente em segundo plano faz uma conversa terminada aparecer "Rodando".
