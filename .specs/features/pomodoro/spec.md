# Pomodoro Specification

**Approved**: 2026-11-03 - user: "User has approved your plan." (plan-mode approval of the combined plan, after choosing "Widget no rodapé sidebar (Recomendado)")

## Problem Statement

Sessões longas com o Claude no iaIDE não têm ritmo: o usuário perde a noção do tempo e não faz pausas. Um timer Pomodoro dentro do app, sempre à vista, dá cadência de foco e descanso sem trocar de ferramenta.

## Goals

- [ ] Iniciar, pausar, pular e resetar um ciclo foco/pausa a partir da barra lateral.
- [ ] Ser avisado (notificação nativa + som) no fim de cada fase, mesmo com o app em segundo plano.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Histórico / estatísticas de pomodoros | Não pedido; fora da primeira versão |
| Integração com o Claude (pausar agentes, bloquear prompts) | Não pedido |
| Ícone na barra de menus do macOS (Tray) | Usuário escolheu o widget na sidebar |
| Auto-iniciar a próxima fase | Usuário escolheu "próxima fase só com clique" |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Onde o relógio roda | Processo main (setTimeout até `endsAt`) | Timers do renderer sofrem throttling com a janela em segundo plano | y |
| Pular conta como fase concluída? | Sim: Pular avança exatamente como uma conclusão, só que sem notificação | Uma regra só, comportamento de apps Pomodoro populares | y |
| Notificação do Pomodoro segue o toggle global de notificações? | Não: dispara sempre que a fase termina; o som segue `pomodoro.sound` | Avisar o fim da fase é a função do Pomodoro | y |
| Desligar o Pomodoro nas Preferências | Reseta o timer e esconde o widget | Evita timer invisível notificando | y |
| Pomodoro ligado por padrão | `enabled: true` | Usuário pediu "a partir de agora" | y |
| Alterar durações com fase em andamento | Fase rodando/pausada mantém o tempo atual; fase ociosa mostra a nova duração | Não interrompe o foco atual | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Ciclo Pomodoro na barra lateral ⭐ MVP

**User Story**: Como usuário do iaIDE, quero um timer Pomodoro no rodapé da barra lateral para alternar foco e pausa sem sair do app.

**Why P1**: É o pedido.

**Acceptance Criteria**:

1. WHEN o usuário aciona Iniciar com o timer ocioso THEN o sistema SHALL colocar a fase atual em execução com término em `agora + duração da fase` (foco = `focusMin` minutos).
2. WHILE uma fase está em execução o widget SHALL mostrar o tempo restante no formato `mm:ss` e o nome da fase ("Foco", "Pausa" ou "Pausa longa").
3. WHEN uma fase de foco termina e o número de focos concluídos no ciclo atinge `cyclesBeforeLong` THEN o sistema SHALL passar para "Pausa longa"; caso contrário SHALL passar para "Pausa".
4. WHEN uma pausa (curta ou longa) termina THEN o sistema SHALL passar para "Foco".
5. WHEN uma pausa longa termina THEN o sistema SHALL zerar o contador de focos concluídos.
6. WHEN uma fase termina pelo relógio THEN o sistema SHALL ficar ocioso na próxima fase, com a duração cheia dela, sem iniciá-la.
7. WHEN o usuário aciona Pausar THEN o sistema SHALL congelar o tempo restante, e WHEN aciona Retomar THEN SHALL voltar a contar a partir desse tempo.
8. WHEN o usuário aciona Pular THEN o sistema SHALL avançar para a próxima fase (mesma regra de 3–5), ociosa, sem notificação.
9. WHEN o usuário aciona Resetar THEN o sistema SHALL voltar para "Foco" ocioso com contador de focos 0.

**Independent Test**: Com foco de 1 min, clicar Iniciar, ver o tempo descer, esperar o fim e ver "Pausa 05:00" ociosa.

---

### P1: Aviso no fim da fase ⭐ MVP

**User Story**: Como usuário, quero ser avisado quando uma fase termina, mesmo com outra janela em foco.

**Why P1**: Sem aviso o timer não serve com o app em segundo plano.

**Acceptance Criteria**:

1. WHEN uma fase de foco termina pelo relógio THEN o sistema SHALL mostrar uma notificação nativa com título "Foco concluído 🍅" e corpo indicando a próxima pausa e sua duração.
2. WHEN uma pausa termina pelo relógio THEN o sistema SHALL mostrar uma notificação nativa com título "Pausa encerrada" e corpo indicando o próximo foco e sua duração.
3. WHERE `pomodoro.sound` está ligado a notificação SHALL tocar o som do sistema; caso contrário SHALL ser silenciosa.

**Independent Test**: Iniciar foco de 1 min, trocar para outro app, receber a notificação com som.

---

### P1: Configuração e persistência ⭐ MVP

**User Story**: Como usuário, quero ajustar durações e não perder o estado ao reabrir o app.

**Why P1**: Durações fixas não servem a todos; reiniciar o app não pode corromper o timer.

**Acceptance Criteria**:

1. The system SHALL usar por padrão foco 25 min, pausa 5 min, pausa longa 15 min, 4 focos por ciclo, som ligado e Pomodoro ligado.
2. IF uma duração fora de 1–180 minutos ou ciclos fora de 1–12 for informado THEN o sistema SHALL limitar o valor ao intervalo (1–180, 1–12), arredondando para inteiro.
3. WHEN o usuário altera uma duração nas Preferências com o timer ocioso THEN o widget SHALL mostrar a nova duração da fase atual.
4. WHEN o app reabre THEN o sistema SHALL restaurar fase, status, término e contador salvos.
5. IF o app reabre com uma fase em execução cujo término já passou THEN o sistema SHALL tratar a fase como concluída (próxima fase ociosa) sem mostrar notificação.
6. WHERE `pomodoro.enabled` está desligado o widget SHALL ficar oculto e o timer SHALL ser resetado.

**Independent Test**: Mudar foco para 10 min em Preferências e ver "Foco 10:00" no widget; iniciar, fechar e reabrir o app e ver o tempo continuando.

---

## Edge Cases

- IF o usuário aciona Pausar com o timer ocioso THEN o sistema SHALL manter o estado inalterado.
- IF o usuário aciona Retomar sem estar pausado THEN o sistema SHALL manter o estado inalterado.
- IF o estado salvo estiver ausente ou inválido THEN o sistema SHALL começar em "Foco" ocioso com contador 0.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| POMO-01 | P1: Ciclo Pomodoro | Tasks | Verified |
| POMO-02 | P1: Aviso no fim da fase | Tasks | Verified |
| POMO-03 | P1: Configuração e persistência | Tasks | Verified |

**Coverage:** 3 total, 3 mapped to tasks, 0 unmapped

---

## Sources

- Conversa de 2026-11-03: escolhas "Widget no rodapé sidebar (Recomendado)" e plano aprovado em `~/.claude/plans/quero-que-tenha-a-eager-rain.md`.

---

## Success Criteria

- [ ] Um ciclo completo foco → pausa → foco roda pelo widget com notificação em cada fim.
- [ ] Reabrir o app no meio de um foco mantém o término original.
