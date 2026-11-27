# Scheduled Tasks Specification

**Approved**: 2026-11-27 - user: "aprovo"

## Problem Statement

A barra lateral só conhece projetos git. Rotinas que não pertencem a um projeto - por exemplo, todo dia gerar o relatório do que subiu no ClickUp e mandar ao gestor - exigem abrir o Claude na pasta certa e colar o mesmo prompt toda vez, no horário certo. Além disso, a lista de projetos ocupa a barra inteira e não pode ser minimizada.

## Goals

- [ ] Uma seção "Tarefas", acima de "Projetos", lista tarefas com nome, pasta, prompt e agenda.
- [ ] No horário agendado o app abre sozinho uma conversa nova do Claude na pasta da tarefa, já com o prompt, intitulada "<tarefa> — dd/mm HH:MM".
- [ ] Horário perdido com o app fechado roda uma vez ao abrir.
- [ ] As seções "Tarefas" e "Projetos" são minimizáveis pelo título, e continuam assim depois de reiniciar.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Rodar com o app fechado (launchd / login item) | Usuário escolheu "Roda ao abrir, 1x" (2026-11-27) |
| Execução headless (`claude -p`) e histórico só de texto | Usuário escolheu abrir uma conversa nova (2026-11-27) |
| Enviar e-mail/mensagem pelo app | O prompt da tarefa decide (ex.: MCP do ClickUp/Gmail) |
| Expressão cron livre, "a cada N horas" | Não pedido; os quatro tipos escolhidos cobrem o caso |
| Contornar o diálogo "trust this folder" do Claude | Comportamento do Claude Code; a conversa fica aguardando o usuário |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| O que o disparo faz | Cria conversa nova na pasta da tarefa com o prompt já enviado; título "<nome> — dd/mm HH:MM" (hora do disparo) | Usuário: "Cria uma nova conversa e o titulo da conversa vai ser a tarefa e o momento de execucao" (2026-11-27) | y |
| App fechado no horário | Ao abrir, cada tarefa ativa com horário perdido roda uma vez, não importa quantos horários perdeu | Usuário: "Roda ao abrir, 1x (Recomendado)" (2026-11-27) | y |
| Tipos de agenda | Todo dia HH:MM; dias da semana HH:MM; uma vez (data e hora); manual | Usuário escolheu os quatro (2026-11-27) | y |
| "Rodar agora" | Existe em toda tarefa, inclusive as agendadas e as pausadas | Usuário: "Manual (botão Rodar agora)" (2026-11-27) | y |
| Permissões | Opção por tarefa "Rodar sem pedir permissão" (`--dangerously-skip-permissions`), desligada por padrão | Usuário: "Opção por tarefa (Recomendado)" (2026-11-27) | y |
| Posição e minimizar | Tarefas acima de Projetos; clicar no título (com chevron) minimiza a seção; lembrado após reiniciar | Usuário: "Tarefas acima de Projetos (Recomendado)" (2026-11-27) | y |
| Execução anterior ainda rodando | Pula o horário e notifica "<tarefa> ainda em execução — horário pulado" | Usuário: "Pula e avisa (Recomendado)" (2026-11-27) | y |
| Execuções na barra | As 3 mais recentes embaixo da tarefa + "Ver todas" que abre a tela da tarefa | Usuário: "Últimas 3 + ver todas (Recomendado)" (2026-11-27) | y |
| Fuso | Hora local da máquina | Único relógio que o usuário vê | n |
| Pasta da tarefa | Qualquer pasta existente; não roda `git init` (diferente de projeto) | Tarefa não é projeto; `~/Sites` não é repo | n |
| "Em execução" | A conversa da última execução está com status ao vivo `running` ou `waiting` | Mesmo status que a barra já mostra | n |
| "Uma vez" depois de disparar | A tarefa fica pausada e segue na lista | Não some trabalho do usuário | n |
| Notificação de início | Execução agendada (não a manual) mostra notificação "Tarefa iniciada: <nome>"; clique abre a conversa | Disparo acontece sem o usuário olhar | n |
| Excluir tarefa | Pede confirmação nativa; conversas já criadas ficam no Claude e somem só da seção | Conversa é do Claude, não da tarefa | n |
| Pausar | Toggle "Ativa"; pausada não dispara pela agenda | Parar sem perder a configuração | n |
| Limites | Nome 1–60 caracteres sem espaços nas pontas; prompt 1–20000 caracteres; ao menos 1 dia na agenda semanal | Evita linhas quebradas e prompts vazios | n |
| Pasta sumiu na hora do disparo | Não roda; notifica "<tarefa>: pasta não encontrada"; a tela da tarefa mostra o último erro | Falha visível | n |
| Janela fechada (macOS, app aberto) | A tarefa dispara mesmo assim; ao reabrir a janela o terminal mostra a saída já produzida | App segue vivo no macOS sem janela | n |
| Notificações desligadas em Preferências | Notificações de tarefa também não aparecem (TSK-39); disparo, pulo e erro seguem | Mesmo interruptor que cala as demais notificações do app; achado do Verifier (2026-11-27) | n |
| Visual da seção Tarefas | Segue o cabeçalho "Projetos" do print (texto pequeno apagado, ícones à direita); ícone de relógio por tarefa | O print fixa o estilo do cabeçalho | n |

**Open questions:** none - all resolved or logged above.

Implicit-requirement dimensions: validation (TSK-03..06), failure states (TSK-21, TSK-22), duplicate handling (TSK-14, TSK-15: catch-up roda 1x, sobreposição pula), concurrency (TSK-15), data lifecycle (TSK-31, TSK-32), state transitions (TSK-16, TSK-33), persistence (TSK-07, TSK-26). Auth, rate limits e dependências externas N/A: app local, o processo `claude` já é tratado pelas features de terminal.

---

## User Stories

### P1: Criar e editar tarefa ⭐ MVP

**User Story**: Como usuário, quero cadastrar uma tarefa com nome, pasta, prompt e agenda, para não repetir o mesmo prompt toda vez.

**Why P1**: Sem tarefa não há o que agendar.

**Acceptance Criteria**:

1. WHEN o usuário usa "Nova tarefa" no cabeçalho "Tarefas" THEN the system SHALL abrir o formulário com os campos Nome, Pasta, Prompt, Agenda, "Rodar sem pedir permissão" (desmarcado) e "Ativa" (marcado). <!-- TSK-01 -->
2. WHEN o usuário usa "Escolher pasta" no formulário THEN the system SHALL abrir o seletor de pasta do sistema e preencher Pasta com a pasta escolhida, sem rodar `git init`. <!-- TSK-02 -->
3. IF o nome tem 0 ou mais de 60 caracteres depois de tirar os espaços das pontas THEN the system SHALL recusar salvar com a mensagem "Nome deve ter de 1 a 60 caracteres". <!-- TSK-03 -->
4. IF o prompt está vazio ou tem mais de 20000 caracteres THEN the system SHALL recusar salvar com a mensagem "Prompt deve ter de 1 a 20000 caracteres". <!-- TSK-04 -->
5. IF a pasta não existe THEN the system SHALL recusar salvar com a mensagem "Pasta não encontrada". <!-- TSK-05 -->
6. IF a agenda é semanal sem dia marcado, ou tem horário fora de 00:00–23:59, ou é "uma vez" com data e hora no passado THEN the system SHALL recusar salvar com a mensagem "Agenda inválida". <!-- TSK-06 -->
7. WHEN o usuário salva uma tarefa válida THEN the system SHALL mostrá-la na seção "Tarefas" e mantê-la depois de reiniciar o app. <!-- TSK-07 -->
8. WHEN o usuário clica numa tarefa da barra THEN the system SHALL abrir a tela da tarefa com o formulário preenchido para edição. <!-- TSK-08 -->
9. WHEN o usuário salva uma tarefa "Uma vez" sem mudar a data e hora já salvas THEN the system SHALL aceitar a edição mesmo com essa data no passado; uma data nova no passado SHALL seguir recusada por TSK-06. <!-- TSK-38 (added after verification: a fired "once" task stays in the list and must stay editable) -->

**Independent Test**: Criar "Relatório" em `~/Sites`, todo dia 18:00; reiniciar; a tarefa está lá e abre editável.

---

### P1: Disparo agendado ⭐ MVP

**User Story**: Como usuário, quero que a tarefa rode sozinha no horário, para receber o relatório sem lembrar de pedir.

**Why P1**: É o pedido central.

**Acceptance Criteria**:

1. WHEN chega o horário de uma tarefa ativa com agenda "Todo dia" THEN the system SHALL disparar a tarefa naquele minuto, todos os dias. <!-- TSK-09 -->
2. WHEN chega o horário de uma tarefa ativa com agenda "Dias da semana" num dia marcado THEN the system SHALL disparar a tarefa, e SHALL não disparar nos dias não marcados. <!-- TSK-10 -->
3. WHEN chega a data e hora de uma tarefa ativa com agenda "Uma vez" THEN the system SHALL disparar a tarefa uma única vez. <!-- TSK-11 -->
4. WHEN uma tarefa dispara THEN the system SHALL abrir uma conversa nova do Claude na pasta da tarefa com o prompt da tarefa já enviado como primeira mensagem. <!-- TSK-12 -->
5. WHEN uma tarefa dispara THEN the system SHALL dar à conversa o título "<nome> — dd/mm HH:MM" com a data e a hora locais do disparo. <!-- TSK-13 -->
6. WHEN o app abre e uma tarefa ativa tem um ou mais horários que passaram desde a última verificação THEN the system SHALL disparar essa tarefa exatamente uma vez. <!-- TSK-14 -->
7. IF a conversa da execução anterior da tarefa está com status `running` ou `waiting` no horário THEN the system SHALL não abrir outra conversa e SHALL mostrar a notificação "<nome> ainda em execução — horário pulado". <!-- TSK-15 -->
8. WHEN uma tarefa "Uma vez" dispara THEN the system SHALL marcá-la como pausada. <!-- TSK-16 -->
9. WHILE uma tarefa está pausada the system SHALL não dispará-la pela agenda. <!-- TSK-17 -->
10. WHERE a tarefa tem "Rodar sem pedir permissão" marcado the system SHALL iniciar o Claude com `--dangerously-skip-permissions`. <!-- TSK-18 -->
11. IF a tarefa não tem "Rodar sem pedir permissão" marcado THEN the system SHALL iniciar o Claude sem `--dangerously-skip-permissions`. <!-- TSK-19 -->
12. WHEN uma tarefa dispara pela agenda THEN the system SHALL mostrar a notificação "Tarefa iniciada: <nome>", e um clique nela SHALL abrir a conversa. <!-- TSK-20 -->
13. IF a pasta da tarefa não existe no disparo THEN the system SHALL não abrir conversa, SHALL mostrar a notificação "<nome>: pasta não encontrada" e SHALL mostrar esse erro na tela da tarefa. <!-- TSK-21 -->
14. WHILE a janela está fechada e o app segue aberto the system SHALL disparar as tarefas no horário, e WHEN a janela reabre THEN the system SHALL mostrar no terminal da conversa a saída produzida enquanto ela estava fechada. <!-- TSK-22 -->
15. WHILE "Notificações" está desligado em Preferências the system SHALL não mostrar as notificações de tarefa (TSK-15, TSK-20, TSK-21) e SHALL seguir disparando, pulando e registrando o erro. <!-- TSK-39 (added after verification) -->

**Independent Test**: Tarefa "Teste" para daqui 1 minuto com prompt "diga ok": no minuto abre conversa "Teste — dd/mm HH:MM" com o prompt enviado.

---

### P1: Rodar agora ⭐ MVP

**User Story**: Como usuário, quero rodar qualquer tarefa na hora, para testar o prompt ou usar tarefas manuais.

**Why P1**: Agenda "Manual" depende disso.

**Acceptance Criteria**:

1. WHEN o usuário usa "Rodar agora" numa tarefa (ativa ou pausada, de qualquer agenda) THEN the system SHALL abrir a conversa nova como em TSK-12 e TSK-13 e mostrar a tela da tarefa com essa conversa em foco. <!-- TSK-23 -->
2. WHILE a agenda da tarefa é "Manual" the system SHALL não dispará-la sozinho. <!-- TSK-24 -->

**Independent Test**: Tarefa manual; "Rodar agora" abre a conversa; esperar um dia não abre nada.

---

### P1: Minimizar seções ⭐ MVP

**User Story**: Como usuário, quero minimizar "Tarefas" e "Projetos", para enxergar o que importa na barra.

**Why P1**: Pedido direto: "toda essa listagem de projetos vai poder ser minimizada".

**Acceptance Criteria**:

1. WHEN o usuário clica no título "Projetos" com a lista visível THEN the system SHALL esconder a lista de projetos e manter o cabeçalho com seus botões visível. <!-- TSK-25 -->
2. WHEN o usuário clica no título "Projetos" com a lista escondida THEN the system SHALL mostrar a lista de projetos. <!-- TSK-26 -->
3. WHEN o usuário clica no título "Tarefas" THEN the system SHALL alternar entre esconder e mostrar a lista de tarefas, mantendo o cabeçalho visível. <!-- TSK-27 -->
4. WHEN o app reinicia THEN the system SHALL mostrar cada seção minimizada ou não como estava ao fechar. <!-- TSK-28 -->
5. The system SHALL mostrar a seção "Tarefas" acima da seção "Projetos", com o cabeçalho no estilo do cabeçalho "Projetos" de `.specs/features/scheduled-tasks/captures/sidebar-current.png`. <!-- TSK-29 -->

**Independent Test**: Minimizar as duas seções, reiniciar: continuam minimizadas.

---

### P2: Lista e histórico

**User Story**: Como usuário, quero ver na barra quando cada tarefa roda e as últimas execuções.

**Why P2**: Útil, mas a tarefa roda sem isso.

**Acceptance Criteria**:

1. The system SHALL mostrar em cada linha de tarefa o nome e o resumo da agenda: "Todo dia HH:MM", "Seg, Qua HH:MM" (dias marcados), "dd/mm HH:MM" (uma vez), "Manual" ou "Pausada". <!-- TSK-30 -->
2. The system SHALL mostrar embaixo de cada tarefa as 3 conversas mais recentes dela, mais nova primeiro, e o link "Ver todas" quando ela tem mais de 3. <!-- TSK-31 -->
3. WHEN o usuário usa "Ver todas" THEN the system SHALL abrir a tela da tarefa com todas as conversas dela, mais nova primeiro. <!-- TSK-32 -->
4. WHEN o usuário clica numa conversa da tarefa THEN the system SHALL abrir essa conversa no terminal, retomando-a se já terminou. <!-- TSK-33 -->
5. WHILE não há tarefas the system SHALL mostrar na seção o texto "Nenhuma tarefa. Use + para agendar um prompt." <!-- TSK-34 -->

---

### P2: Pausar e excluir

**User Story**: Como usuário, quero pausar ou apagar uma tarefa.

**Why P2**: Ciclo de vida da tarefa.

**Acceptance Criteria**:

1. WHEN o usuário desmarca "Ativa" e salva THEN the system SHALL parar de disparar a tarefa pela agenda e mostrar "Pausada" na linha. <!-- TSK-35 -->
2. WHEN o usuário usa "Excluir tarefa" THEN the system SHALL pedir confirmação "Excluir a tarefa <nome>? As conversas já criadas continuam no Claude." <!-- TSK-36 -->
3. WHEN o usuário confirma a exclusão THEN the system SHALL remover a tarefa da seção e não dispará-la mais. <!-- TSK-37 -->

---

## Edge Cases

- WHEN o usuário edita o horário de uma tarefa THEN o próximo disparo SHALL seguir o horário novo, sem disparo de recuperação pelo horário antigo.
- WHEN uma tarefa é criada com horário diário que já passou hoje THEN o primeiro disparo SHALL ser amanhã nesse horário.
- IF o Mac dormiu durante o horário THEN ao acordar com o app aberto a tarefa SHALL disparar uma vez (mesma regra de TSK-14).
- IF o prompt tem aspas, `$`, crase ou quebras de linha THEN o Claude SHALL receber o texto exatamente como digitado.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| TSK-01 | P1: Criar e editar | Tasks | Pending |
| TSK-02 | P1: Criar e editar | Tasks | Pending |
| TSK-03 | P1: Criar e editar | Tasks | Pending |
| TSK-04 | P1: Criar e editar | Tasks | Pending |
| TSK-05 | P1: Criar e editar | Tasks | Pending |
| TSK-06 | P1: Criar e editar | Tasks | Pending |
| TSK-07 | P1: Criar e editar | Tasks | Pending |
| TSK-08 | P1: Criar e editar | Tasks | Pending |
| TSK-09 | P1: Disparo agendado | Tasks | Pending |
| TSK-10 | P1: Disparo agendado | Tasks | Pending |
| TSK-11 | P1: Disparo agendado | Tasks | Pending |
| TSK-12 | P1: Disparo agendado | Tasks | Pending |
| TSK-13 | P1: Disparo agendado | Tasks | Pending |
| TSK-14 | P1: Disparo agendado | Tasks | Pending |
| TSK-15 | P1: Disparo agendado | Tasks | Pending |
| TSK-16 | P1: Disparo agendado | Tasks | Pending |
| TSK-17 | P1: Disparo agendado | Tasks | Pending |
| TSK-18 | P1: Disparo agendado | Tasks | Pending |
| TSK-19 | P1: Disparo agendado | Tasks | Pending |
| TSK-20 | P1: Disparo agendado | Tasks | Pending |
| TSK-21 | P1: Disparo agendado | Tasks | Pending |
| TSK-22 | P1: Disparo agendado | Tasks | Pending |
| TSK-23 | P1: Rodar agora | Tasks | Pending |
| TSK-24 | P1: Rodar agora | Tasks | Pending |
| TSK-25 | P1: Minimizar seções | Tasks | Pending |
| TSK-26 | P1: Minimizar seções | Tasks | Pending |
| TSK-27 | P1: Minimizar seções | Tasks | Pending |
| TSK-28 | P1: Minimizar seções | Tasks | Pending |
| TSK-29 | P1: Minimizar seções | Tasks | Pending |
| TSK-30 | P2: Lista e histórico | Tasks | Pending |
| TSK-31 | P2: Lista e histórico | Tasks | Pending |
| TSK-32 | P2: Lista e histórico | Tasks | Pending |
| TSK-33 | P2: Lista e histórico | Tasks | Pending |
| TSK-34 | P2: Lista e histórico | Tasks | Pending |
| TSK-35 | P2: Pausar e excluir | Tasks | Pending |
| TSK-36 | P2: Pausar e excluir | Tasks | Pending |
| TSK-37 | P2: Pausar e excluir | Tasks | Pending |
| TSK-38 | P1: Criar e editar | Tasks | Pending |
| TSK-39 | P1: Disparo agendado | Tasks | Pending |

**Coverage:** 37 total, 0 mapped to tasks, 37 unmapped ⚠️ (mapped in tasks.md)

---

## Differences from the source

The "Tarefas" section is an addition above the source's "Projetos" header.

| Source shows | Product shows | Confirmed |
| ------------ | ------------- | --------- |
| "Projetos" title without a chevron | Chevron before "Projetos" (and "Tarefas"); a click minimizes the list | y - AD-002 |

## Sources

- Pedido do usuário (2026-11-27) e respostas às perguntas - decisões na tabela acima.
- ![sidebar-current](captures/sidebar-current.png) - binding - barra lateral atual: navegação "Visão geral"/"Marketplace" e cabeçalho "Projetos" com olhinho, + e adicionar pasta; fixa o estilo do novo cabeçalho "Tarefas".

---

## Success Criteria

- [ ] Uma tarefa diária às 18:00 abre a conversa "<nome> — dd/mm 18:00" sem intervenção, por dias seguidos.
- [ ] Abrir o app às 19:00 depois de perder as 18:00 abre exatamente uma conversa.
- [ ] As duas seções minimizadas seguem minimizadas depois de reiniciar.
