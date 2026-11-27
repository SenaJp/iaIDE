# Scheduled Tasks Context

**Gathered:** 2026-11-27
**Spec:** `.specs/features/scheduled-tasks/spec.md`
**Status:** Ready for design

---

## Feature Boundary

Seção "Tarefas" na barra lateral (acima de "Projetos") com tarefas de prompt agendado: cada uma roda o Claude numa pasta escolhida e abre uma conversa nova no horário. As seções "Tarefas" e "Projetos" são minimizáveis.

---

## Implementation Decisions

### Execução

- Cria conversa nova; título = nome da tarefa + momento da execução. User: "Cria uma nova conversa e o titulo da conversa vai ser a tarefa e o momento de execucao".
- Execução anterior ainda rodando: pula o horário e avisa. User: "Pula e avisa (Recomendado)".
- Permissões: checkbox por tarefa, desligado por padrão. User: "Opção por tarefa (Recomendado)".

### Agenda

- Tipos: todo dia HH:MM, dias da semana HH:MM, uma vez (data e hora), manual com "Rodar agora". User escolheu os quatro.
- App fechado: roda 1x ao abrir. User: "Roda ao abrir, 1x (Recomendado)".

### Barra lateral

- Tarefas acima de Projetos; título com chevron minimiza a seção. User: "Tarefas acima de Projetos (Recomendado)".
- Últimas 3 execuções por tarefa + "Ver todas". User: "Últimas 3 + ver todas (Recomendado)".

### Agent's Discretion

None.

### Declined / Undiscussed Gray Areas → Assumptions

Fuso local, pasta sem `git init`, definição de "em execução", "uma vez" vira pausada, notificação de início, confirmação ao excluir, toggle "Ativa", limites de nome/prompt, pasta sumida, janela fechada no macOS - todos na tabela Assumptions do spec com `n`.

---

## Specific References

- Print da barra atual (`captures/sidebar-current.png`): estilo do cabeçalho "Projetos".
- Exemplo do usuário: relatório diário do que subiu no ClickUp para o gestor.

---

## Deferred Ideas

- Rodar com o app fechado (launchd).
