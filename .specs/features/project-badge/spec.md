# Project Badge Specification

**Approved**: 2026-11-25 - user: "Sim"

## Problem Statement

Hoje a cor do projeto é um quadradinho de 10 px antes do nome (`ProjectColor`, `src/renderer/src/features/sidebar/Sidebar.tsx`) e o nome fica em texto solto na barra lateral. O pedido: "Quero algo com mais profundidade, não somente um quadradinho do lado esquerdo para colocar a cor, mas que a cor fique atrás do nome do projeto como um todo e seja possível colocar um emoji ao invés da cor no lado do projeto. A cor fica no bloco atrás do nome do projeto, que vai dar profundidade no nome, e do lado esquerdo pode ser colocado um emoji." Captura do estado atual: `captures/current.png` (não vinculante: mostra o que sai).

## Goals

- [ ] Cada projeto na barra lateral é uma placa com profundidade, na cor do projeto.
- [ ] O usuário marca um projeto com um emoji, escolhido de uma grade ou digitado.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Placa nas linhas de worktree (`Strip`) | Pedido fala do nome do projeto |
| Emoji em outros lugares (Visão geral, títulos de janela) | Pedido fala da barra lateral |
| Seletor de emoji próprio com busca por nome | Usuário escolheu "Grade curada + campo livre"; o campo aceita o seletor do macOS |
| Mudar a lista de cores prontas (`PROJECT_COLORS`) | Não pedido |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Extensão da placa | A linha inteira do projeto: seta, emoji, nome, contadores e botões ficam sobre a placa | Usuário: "Linha inteira do projeto (Recommended)" | y |
| Profundidade | Degradê vertical da cor (mais clara em cima), borda na cor, brilho fino no topo e sombra curta embaixo, como uma etiqueta em relevo | Pedido: "vai dar profundidade no nome" | y |
| Projeto sem cor | Placa no mesmo formato e relevo, em tom neutro do tema | Usuário: "Placa neutra em relevo (Recommended)" | y |
| Cor do texto na placa | Derivada da cor do projeto (um tom dela, não cinza), com contraste mínimo de 4.5:1 contra a placa em todos os temas | Legibilidade; texto cinza sobre cor fica lavado | y |
| Escolha do emoji | No mesmo popover da cor: grade de 32 emojis e um campo onde se digita ou cola qualquer emoji (⌃⌘Espaço abre o seletor do macOS), mais "Sem emoji" | Usuário: "Grade curada + campo livre (Recommended)" | y |
| Emoji e cor | Independentes: o projeto pode ter emoji, cor, os dois ou nenhum | "colocar um emoji ao invés da cor no lado": o lado esquerdo deixa de ser a cor, a cor vai para a placa | y |
| O que vale como emoji | O primeiro grafema do texto, desde que seja um emoji (pictográfico, bandeira ou keycap); texto comum é recusado | Evita letras soltas no lugar do emoji | y |
| Sem emoji | O espaço à esquerda fica vazio; ao passar o mouse aparece o botão de aparência | Mesmo comportamento do quadradinho tracejado de hoje | y |
| Onde abre a escolha | Clique no emoji (ou no espaço dele) abre o popover "Aparência" com cor e emoji | Um lugar só para os dois | y |
| Persistência | Coluna `emoji` na tabela `projects` (migração), canal `projects:setEmoji` | Mesmo padrão de `color` | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Placa do projeto ⭐ MVP

**User Story**: Como usuário do iaIDE, quero que cada projeto apareça como uma placa na sua cor, para distinguir os projetos de relance.

**Acceptance Criteria**:

1. WHILE um projeto tem cor a linha do projeto na barra lateral SHALL ter ao fundo uma placa em degradê vertical dessa cor, com borda, brilho no topo e sombra embaixo.
2. WHILE um projeto não tem cor a linha SHALL ter a mesma placa em tom neutro do tema.
3. The system SHALL desenhar o nome, a seta e os contadores sobre a placa com contraste de pelo menos 4.5:1 contra o meio do degradê, para todas as cores prontas e todos os temas.
4. The system SHALL não mostrar mais o quadradinho de cor à esquerda do nome.
5. WHEN o usuário escolhe uma cor (pronta, personalizada ou "Sem cor") pelo popover ou pelo menu de contexto THEN a placa SHALL mudar na hora.

**Independent Test**: Escolher "Vermelho" num projeto: a linha vira uma placa vermelha em relevo com o nome legível; "Sem cor": placa neutra.

### P1: Emoji do projeto ⭐ MVP

**User Story**: Como usuário, quero pôr um emoji à esquerda do nome do projeto.

**Acceptance Criteria**:

1. WHEN o usuário clica no espaço do emoji THEN o sistema SHALL abrir o popover "Aparência" com as cores e uma grade de 32 emojis.
2. WHEN o usuário clica num emoji da grade THEN o sistema SHALL mostrá-lo à esquerda do nome, salvá-lo e fechar o popover.
3. WHEN o usuário digita ou cola um emoji no campo "Outro" e confirma com Enter THEN o sistema SHALL usar o primeiro grafema desse texto como emoji do projeto.
4. IF o texto do campo não começa com um emoji THEN o sistema SHALL não salvar e mostrar "Use um emoji".
5. WHEN o usuário clica "Sem emoji" THEN o sistema SHALL remover o emoji do projeto.
6. The system SHALL manter o emoji depois de reiniciar o app.
7. IF o emoji salvo não for aceito pelo main (ex.: texto) THEN o sistema SHALL recusar com "Emoji inválido" e manter o anterior.

**Independent Test**: Escolher 🚀 na grade: aparece antes do nome; colar "🇧🇷abc" no campo: fica 🇧🇷; "Sem emoji": some; reiniciar: o escolhido continua.

---

## Edge Cases

- WHEN o nome do projeto é longo THEN o nome SHALL ser truncado com reticências dentro da placa, sem empurrar os botões para fora.
- WHILE o popover está aberto Escape ou clique fora SHALL fechá-lo sem mudar nada.

---

### PB-04: Edge Cases do Verifier

Achados do Verifier em 2026-11-25 (`verification.md`); cada regra nova tem uma check em tasks.md.

**Acceptance Criteria**:

1. WHEN o usuário clica no espaço do emoji com o ponteiro sobre a linha do projeto THEN o sistema SHALL abrir o popover "Aparência" logo abaixo do espaço, inteiro dentro da janela e sem corte pela barra lateral.
2. The system SHALL pintar o contador de pendências com cores da placa: texto com contraste de pelo menos 4.5:1 contra o fundo do contador e fundo com contraste de pelo menos 1.3:1 contra o meio da placa, para todas as cores prontas e todos os temas.
3. IF o main recusa o emoji (ex.: "Emoji inválido") THEN o sistema SHALL manter o popover aberto com a mensagem do main e mostrar de novo o emoji anterior.
4. WHILE o projeto tem cor o texto da placa (nome, seta e contagem de worktrees) SHALL ter o matiz da cor do projeto, a no máximo 15° dele, para todas as cores prontas e todos os temas.
5. IF o primeiro grafema é um símbolo que se escreve como texto (©, ®, ™, ↔, ‼, ▶, ⬆, 〰, ☺, ❤) sem U+FE0F THEN o sistema SHALL recusá-lo como emoji, e seguido de U+FE0F (❤️) SHALL aceitá-lo.
6. The system SHALL manter contraste de pelo menos 1.06:1 entre o topo e a base do degradê e entre a borda e o meio da placa, para qualquer cor, inclusive uma igual ao painel do tema.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| PB-01 | P1: Placa do projeto | Tasks | Pending |
| PB-02 | P1: Emoji do projeto | Tasks | Pending |
| PB-03 | Edge Cases | Tasks | Pending |
| PB-04 | PB-04: Edge Cases do Verifier | Execute | Pending |

---

## Sources

- Pedido do usuário no chat de 2026-11-25 e respostas: "Linha inteira do projeto (Recommended)", "Grade curada + campo livre (Recommended)", "Placa neutra em relevo (Recommended)".
- ![current](captures/current.png) - non-binding - user: "não estou agradando da forma como está" (estado que sai)

---

## Success Criteria

- [ ] Projetos distinguíveis de relance pela placa e pelo emoji.
