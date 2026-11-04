# Attention (pendências e notificações) Specification

**Approved**: 2026-11-04 - user: "User has approved your plan." (plan-mode approval of `~/.claude/plans/quero-que-o-chat-dynamic-scott.md`, after choosing "Aguardando + não lido (Recomendado)", "Toasts + central (Recomendado)" and every desktop extra)

## Problem Statement

Quando o Claude para e precisa do usuário, a barra lateral mostra só um ponto de 1,5 px. Um chat que terminou o turno fica igual a um chat já lido. O usuário perde pendências entre vários projetos. As notificações do sistema existem, mas o clique não leva a lugar nenhum. Dentro do app não há aviso, e não dá para escolher o som de cada evento.

## Goals

- [ ] Um chat com pendência (aguardando ou não lido) se destaca na barra lateral sem que o usuário precise procurar.
- [ ] Toda pendência chega por um canal configurável: toast, central, notificação do sistema, Dock e som.
- [ ] O usuário escolhe um som para "aguardando interação" e outro para "terminou o turno", inclusive arquivos próprios.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Pendência de sessões abertas fora do IAide | Os hooks só são injetados em sessões que o IAide lança (`claude --settings`) |
| Persistir "lido" e a central entre reinícios | O estado ao vivo já é só em memória; ao reabrir, nenhum chat está aguardando |
| Ícone na barra de menus (Tray) | Não pedido |
| Notificação por e-mail, celular ou webhook | "Fora do app" = notificação do sistema e Dock |
| Gravar som dentro do app | Pedido é importar arquivos próprios |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| O que é "pendência" | `waiting` (permissão/resposta) ou `unread` (terminou o turno e o chat não foi aberto depois) | Escolha do usuário | y |
| Quando um chat conta como "visto" | Quando é a aba ativa da worktree aberta e a janela do IAide está em foco | É o único momento em que o usuário vê o terminal | y |
| Aviso de inatividade do Claude (`Notification` com `notification_type: "idle_prompt"`) | Não muda o estado e não gera aviso | Ele repete um `Stop` já avisado e apagaria a diferença entre aguardando e não lido | y |
| `enabled` existente | Passa a significar só "notificações do sistema" | Usuários atuais mantêm o comportamento | y |
| Toast com a janela sem foco | Não mostra toast; a central registra e o sistema avisa | O toast não seria visto | y |
| Canais quando o usuário já está vendo o chat | Nenhum canal do app (toast, central, som do app) dispara | Ele já está vendo | y |
| Som duplicado | Quando o som do app toca para um evento, a notificação do sistema vai silenciosa | Evita dois sons | y |
| Padrões de som | "aguardando" = `preset:chime`, "terminou" = `preset:soft`, volume 70, som do app ligado | Dois sons distintos já na primeira execução | y |
| Formatos de som importado | mp3, wav, ogg, m4a, aac, aiff; até 5 MB | Formatos que o Chromium do Electron toca no macOS | y |
| Tamanho da central | Últimos 50 avisos, mais novos no topo | Histórico curto da sessão | y |
| Tempo do toast | 10 s para aguardando, 6 s para terminou; o hover pausa | Aguardando pede ação | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Estado de pendência ⭐ MVP

**User Story**: Como usuário com vários chats abertos, quero que o IAide saiba quais chats precisam de mim para que eu não perca nenhum.

**Why P1**: Todos os outros canais dependem dessa regra.

**Acceptance Criteria**:

1. WHEN o estado ao vivo de um chat é `waiting` THEN o sistema SHALL classificar o chat como pendência `waiting`.
2. WHEN o último evento de um chat é `Stop` e esse evento é mais novo que a última vez que o chat foi visto THEN o sistema SHALL classificar o chat como pendência `unread`.
3. WHEN o chat é visto depois do `Stop` THEN o sistema SHALL deixar de classificá-lo como pendência.
4. IF um chat está `running`, `exited`, ou `idle` sem `Stop` THEN o sistema SHALL não classificá-lo como pendência.
5. WHEN um hook `Notification` chega com `notification_type` igual a `idle_prompt` THEN o sistema SHALL manter o estado anterior do chat.
6. WHEN a lista de estados ao vivo muda THEN o sistema SHALL contar as pendências `waiting` e `unread` separadamente, no total e por worktree.
7. WHEN um hook `Notification` chega com `notification_type` igual a `idle_prompt` THEN o sistema SHALL não disparar nenhum canal de aviso.

**Independent Test**: Um chat pedindo permissão conta como `waiting`; um que terminou conta como `unread` até ser aberto.

---

### P1: Destaque na barra lateral ⭐ MVP

**User Story**: Como usuário, quero ver de relance qual chat está pendente, mesmo em outro projeto.

**Why P1**: É o pedido "o chat que estiver pendência fique com um destaque maior".

**Acceptance Criteria**:

1. WHILE um chat está pendente `waiting` a linha dele na barra lateral SHALL ter fundo âmbar, borda âmbar à esquerda, título em destaque e o rótulo "Aguardando você" no lugar do horário.
2. WHILE um chat está pendente `unread` a linha dele SHALL ter ponto cheio na cor `run`, título em destaque e o rótulo "Nova resposta" no lugar do horário.
3. The system SHALL ordenar os chats de uma worktree com `waiting` primeiro, depois `unread`, depois fixados, depois o mais recente.
4. WHILE um chat está pendente a barra lateral SHALL listá-lo mesmo que a worktree dele não esteja aberta.
5. WHILE uma worktree tem um chat `waiting` a linha da worktree SHALL ter fundo âmbar.
6. WHILE um projeto tem chats pendentes o cabeçalho do projeto SHALL mostrar um contador com o total de pendências.
7. WHILE o chat de uma aba de terminal está pendente a aba SHALL mostrar o mesmo ponto da linha do chat.

**Independent Test**: Pedir uma permissão num chat e abrir outra worktree: a linha do chat fica âmbar, vai para o topo e o projeto mostra "1".

---

### P1: Notificações dentro do app ⭐ MVP

**User Story**: Como usuário trabalhando em outro chat, quero um aviso dentro do app para responder sem procurar.

**Why P1**: Pedido explícito "notificações no app".

**Acceptance Criteria**:

1. WHERE `toasts` está ligado, WHEN um aviso chega com a janela em foco e o usuário não está vendo aquele chat THEN o sistema SHALL mostrar um toast com o título da worktree, a mensagem e o botão "Abrir chat".
2. WHEN o usuário aciona "Abrir chat" num toast THEN o sistema SHALL abrir aquele chat e fechar o toast.
3. The system SHALL mostrar no máximo 3 toasts ao mesmo tempo, fechando o mais antigo.
4. WHEN um toast completa 10 s (aguardando) ou 6 s (terminou) sem hover THEN o sistema SHALL fechá-lo.
5. WHERE `center` está ligado, WHEN um aviso chega e o usuário não está vendo aquele chat THEN o sistema SHALL guardá-lo na central como não lido, mantendo os 50 mais novos.
6. The system SHALL mostrar no sino da barra lateral o número de avisos não lidos da central.
7. WHEN o usuário aciona um item da central THEN o sistema SHALL abrir aquele chat e marcar o item como lido.
8. WHEN um chat é visto THEN o sistema SHALL marcar como lidos os avisos da central daquele chat.
9. WHEN o usuário aciona "Marcar todas como lidas" THEN o sistema SHALL marcar todos os avisos como lidos; WHEN aciona "Limpar" THEN SHALL esvaziar a central.

**Independent Test**: Com o chat A pedindo permissão e o usuário no chat B, aparece um toast; o sino mostra 1; clicar "Abrir chat" leva ao chat A e o sino volta a 0.

---

### P1: Notificações fora do app ⭐ MVP

**User Story**: Como usuário em outro aplicativo, quero ser chamado de volta ao chat certo.

**Why P1**: Pedido explícito "notificações desktop".

**Acceptance Criteria**:

1. WHERE `enabled` está ligado, WHEN um aviso chega e (`whenFocused` está ligado ou a janela não está em foco) THEN o sistema SHALL mostrar uma notificação do sistema.
2. WHEN o usuário clica numa notificação do sistema THEN o sistema SHALL trazer a janela do IAide para frente e abrir aquele chat.
3. WHERE `dockBadge` está ligado o ícone do Dock SHALL mostrar o total de pendências (`waiting` + `unread`), sem número quando é 0.
4. IF `dockBadge` está desligado THEN o ícone do Dock SHALL não mostrar número.
5. WHERE `dockBounce` está ligado, WHEN chega um aviso de aguardando com a janela sem foco THEN o ícone do Dock SHALL pular uma vez.

**Independent Test**: Com outro app em foco, uma permissão gera notificação e o Dock pula; clicar na notificação abre o chat certo e o número do Dock cai.

---

### P1: Sons personalizados ⭐ MVP

**User Story**: Como usuário, quero um som para "aguardando interação" e outro para "terminou" para saber o que aconteceu sem olhar.

**Why P1**: Pedido explícito "sons personalizados de quando finaliza o chat ou quando o chat está aguardando interação".

**Acceptance Criteria**:

1. The system SHALL oferecer para cada evento (aguardando, terminou) a escolha entre "Nenhum", os sons prontos `chime`, `soft`, `ping`, `pop`, `bell` e os arquivos importados.
2. WHERE `appSound` está ligado, WHEN um aviso chega e o usuário não está vendo aquele chat THEN o sistema SHALL tocar o som escolhido para aquele evento no volume escolhido (0–100).
3. IF o som escolhido é "Nenhum" ou `appSound` está desligado THEN o sistema SHALL não tocar som do app para aquele evento.
4. WHEN o som do app toca para um aviso THEN a notificação do sistema do mesmo aviso SHALL ser silenciosa.
5. WHEN o usuário importa um arquivo mp3, wav, ogg, m4a, aac ou aiff de até 5 MB THEN o sistema SHALL copiá-lo para o perfil e listá-lo como opção.
6. IF o arquivo importado tem outra extensão ou passa de 5 MB THEN o sistema SHALL recusar com a mensagem "Escolha um som mp3, wav, ogg, m4a, aac ou aiff" ou "O som passa de 5 MB".
7. WHEN o usuário aciona ▶ ao lado de um evento THEN o sistema SHALL tocar o som escolhido para ele.
8. IF o som salvo aponta para um preset desconhecido ou um arquivo que não existe mais THEN o sistema SHALL usar o som padrão daquele evento.
9. WHEN o usuário remove um arquivo importado THEN o sistema SHALL apagá-lo do perfil e os eventos que o usavam SHALL voltar ao som padrão.

**Independent Test**: Escolher `ping` para aguardando e um mp3 próprio para terminou; cada evento toca o seu som, sem som duplicado do sistema.

---

### P1: Configuração ⭐ MVP

**User Story**: Como usuário, quero ligar e desligar cada canal em Preferências.

**Why P1**: Pedido "tudo isso configurado".

**Acceptance Criteria**:

1. The system SHALL usar por padrão: avisar em aguardando e em terminou, notificação do sistema ligada, som do sistema ligado, avisar com a janela em foco desligado, número no Dock ligado, Dock pular ligado, toasts ligados, central ligada, som do app ligado.
2. IF as preferências salvas não têm os campos novos THEN o sistema SHALL preencher cada um com o padrão e manter os valores salvos.
3. WHERE `onAttention` está desligado o sistema SHALL não disparar nenhum canal para avisos de aguardando; WHERE `onStop` está desligado, nenhum canal para avisos de terminou.
4. IF o volume salvo está fora de 0–100 THEN o sistema SHALL limitá-lo ao intervalo, arredondado.
5. WHEN o usuário aciona "Testar" no grupo "No app" THEN o sistema SHALL mostrar um toast de teste e tocar o som de aguardando.

**Independent Test**: Desligar "Toasts" em Preferências: o próximo aviso não mostra toast, mas a central e o sistema continuam.

---

## Edge Cases

- IF o hook não informa `notification_type` THEN o sistema SHALL tratar o `Notification` como aguardando.
- IF um aviso chega de um chat sem aba aberta THEN "Abrir chat" SHALL retomar a conversa numa aba nova.
- IF a notificação do sistema não é suportada THEN os canais do app SHALL funcionar mesmo assim.
- IF a janela do IAide está fechada com o app rodando (macOS) THEN a notificação do sistema SHALL tocar o som do sistema conforme `sound`, já que não há janela para tocar o som do app.
- IF a janela do IAide está fechada WHEN o usuário clica numa notificação do sistema THEN o sistema SHALL abrir uma janela nova naquele chat.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| ATTN-01 | P1: Estado de pendência | Tasks | Verified |
| ATTN-02 | P1: Destaque na barra lateral | Tasks | Verified |
| ATTN-03 | P1: Notificações dentro do app | Tasks | Verified |
| ATTN-04 | P1: Notificações fora do app | Tasks | Verified |
| ATTN-05 | P1: Sons personalizados | Tasks | Verified |
| ATTN-06 | P1: Configuração | Tasks | Verified |

**Coverage:** 6 total, 6 mapped to tasks, 0 unmapped

---

## Sources

- Conversa de 2026-11-04: pedido, captura da tela atual (mostra a barra lateral de hoje; não desenha tela nova), respostas às três perguntas e o pedido de sons personalizados.
- Plano aprovado: `~/.claude/plans/quero-que-o-chat-dynamic-scott.md`.
- Código atual: `src/main/services/hookBridge.ts` (estado ao vivo), `src/main/index.ts:80-89,217-233` (notificação nativa), `src/renderer/src/features/sidebar/ChatList.tsx` (linhas dos chats).

---

## Success Criteria

- [ ] Uma permissão pedida em outro projeto aparece na barra lateral, num toast, no sino e no Dock sem nenhum clique.
- [ ] Cada evento toca o seu som escolhido, e cada canal desliga sozinho em Preferências.
