# Sidebar Collapse Specification

**Approved**: 2026-11-27 - user: "aprovo, e isso que falou que ficou de fora coloque no bolo,"

## Problem Statement

A barra lateral cresce rápido: cada worktree lista seus cards de conversa logo abaixo e não há como recolhê-los, nem como recolher todos os projetos e conversas de uma vez.

## Goals

- [ ] Clicar de novo na worktree aberta recolhe e mostra as conversas dela.
- [ ] Um botão ao lado do olhinho, no cabeçalho "Projetos", recolhe todos os projetos e todas as conversas, e expande tudo quando os projetos já estão recolhidos.
- [ ] O que está recolhido continua recolhido depois de reiniciar o app.
- [ ] ⌘⇧E faz o mesmo que o botão.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Limpar conversas sem atividade há mais de X dias | Já existe: feature `old-cleanup` (lixeira do cabeçalho, aprovada em 2026-11-25) |
| Os demais atalhos da feature `shortcuts` | Só ⌘⇧E entra aqui |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Clique na worktree | Na worktree já aberta: alterna conversas recolhidas/visíveis. Em outra worktree: abre e mostra as conversas | Usuário: "Alterna" (2026-11-12) | y |
| Estado inicial das conversas | Visíveis | Comportamento atual | y |
| Dica do gesto | `title` da linha da worktree aberta: "Clique de novo para recolher as conversas" ou "Clique de novo para mostrar as conversas" | Gesto novo precisa ser descobrível | y |
| O que o botão do topo recolhe | Todos os projetos e as conversas de todas as worktrees listadas | Usuário: "Projetos e conversas" (2026-11-27) | y |
| Posição do botão | Ao lado do olhinho, no cabeçalho "Projetos" | Usuário: "do lado do botão de olhinho" (2026-11-27) | y |
| Rótulo do botão | "Recolher tudo" enquanto algum projeto está expandido; "Expandir tudo" quando todos estão recolhidos | Estado visível é o dos projetos; conversas recolhidas dentro de projeto recolhido não aparecem | y |
| O que "Expandir tudo" faz | Expande todos os projetos e mostra as conversas de todas as worktrees | Inverso de "Recolher tudo" | n |
| Botão do topo sem projetos | Não aparece | Nada a recolher | y |
| Worktree que aparece depois de "Recolher tudo" | Conversas visíveis (padrão) | Só recolhe o que estava listado no clique | n |
| Itens fora do escopo anterior | Entram: lembrar o recolhido e o atalho; a limpeza já existe em `old-cleanup` | Usuário: "isso que falou que ficou de fora coloque no bolo" (2026-11-27) | y |
| O que é lembrado | Projetos recolhidos e worktrees com conversas recolhidas, salvos nas Preferências | Mesmo lugar do filtro do olhinho (`sidebarRunningOnly`) | n |
| Atalho | ⌘⇧E no macOS, Ctrl+Shift+E nos demais; vale com o terminal focado; tecla segurada alterna uma vez | Já previsto na tabela da spec `shortcuts` ("Recolher/expandir tudo"); mesmo tratamento do ⌘B | n |

**Open questions:** none - all resolved or logged above.

Persistence: coberta por P2 "Lembrar o recolhido" (Preferências, com preenchimento de valores ausentes ou inválidos). Remaining implicit-requirement dimensions (auth, rate limits, external dependencies) N/A for this scope: UI local.

---

## User Stories

### P1: Recolher as conversas de uma worktree ⭐ MVP

**User Story**: Como usuário, quero recolher as conversas da worktree aberta clicando nela, para enxergar o resto da barra lateral.

**Why P1**: Pedido direto.

**Acceptance Criteria**:

1. WHEN o usuário clica na worktree já aberta com as conversas visíveis THEN the system SHALL esconder os cards de conversa dela.
2. WHEN o usuário clica na worktree já aberta com as conversas recolhidas THEN the system SHALL mostrar os cards de conversa dela.
3. WHEN o usuário clica numa worktree que não está aberta THEN the system SHALL abri-la e mostrar os cards de conversa dela.
4. The system SHALL mostrar as conversas de toda worktree que o usuário ainda não recolheu.
5. WHILE uma worktree está aberta the system SHALL mostrar no `title` da linha "Clique de novo para recolher as conversas" quando as conversas estão visíveis e "Clique de novo para mostrar as conversas" quando estão recolhidas.

**Independent Test**: Clicar duas vezes na worktree aberta: cards somem e voltam.

---

### P1: Recolher tudo ⭐ MVP

**User Story**: Como usuário, quero um botão ao lado do olhinho que recolha todos os projetos e conversas.

**Why P1**: Pedido direto.

**Acceptance Criteria**:

1. WHILE algum projeto está expandido the system SHALL mostrar ao lado do olhinho o botão "Recolher tudo".
2. WHILE todos os projetos estão recolhidos the system SHALL mostrar ao lado do olhinho o botão "Expandir tudo".
3. WHEN o usuário usa "Recolher tudo" THEN the system SHALL recolher todos os projetos.
4. WHEN o usuário usa "Recolher tudo" THEN the system SHALL recolher as conversas de todas as worktrees listadas, de modo que expandir um projeto depois mostra as worktrees sem cards de conversa.
5. WHEN o usuário usa "Expandir tudo" THEN the system SHALL expandir todos os projetos.
6. WHEN o usuário usa "Expandir tudo" THEN the system SHALL mostrar as conversas de todas as worktrees listadas.
7. WHERE não há projeto cadastrado the system SHALL não mostrar o botão.

**Independent Test**: Botão recolhe tudo, ícone e rótulo mudam; expandir um projeto à mão mostra worktrees sem conversas; "Expandir tudo" volta tudo.

---

### P2: Lembrar o recolhido

**User Story**: Como usuário, quero que a barra lateral volte como deixei depois de reiniciar o app.

**Why P2**: Pedido junto ("coloque no bolo"); não bloqueia o MVP.

**Acceptance Criteria**:

1. WHEN o app abre THEN the system SHALL mostrar recolhidos os projetos que estavam recolhidos ao fechar.
2. WHEN o app abre THEN the system SHALL mostrar recolhidas as conversas das worktrees que estavam recolhidas ao fechar.
3. IF as Preferências salvas não têm a lista de recolhidos ou ela não é uma lista de textos THEN the system SHALL tratar todos os projetos e conversas como expandidos.

**Independent Test**: Recolher um projeto e as conversas de uma worktree, reiniciar o app: os dois continuam recolhidos.

---

### P2: Atalho ⌘⇧E

**User Story**: Como usuário, quero recolher e expandir tudo pelo teclado.

**Why P2**: Pedido junto ("coloque no bolo").

**Acceptance Criteria**:

1. WHEN o usuário usa ⌘⇧E (Ctrl+Shift+E fora do macOS) THEN the system SHALL fazer o mesmo que o botão "Recolher tudo" / "Expandir tudo" mostrado naquele momento.
2. WHILE o terminal está focado the system SHALL tratar ⌘⇧E como atalho do app, sem enviar a tecla ao terminal.
3. WHILE a tecla está segurada the system SHALL alternar uma vez só.
4. The system SHALL mostrar "(⌘⇧E)" no rótulo do botão no macOS e "(Ctrl+Shift+E)" nos demais.

**Independent Test**: Com o terminal focado, ⌘⇧E recolhe tudo; de novo expande tudo.

---

## Edge Cases

- WHEN uma worktree surge na lista depois de "Recolher tudo" THEN the system SHALL mostrar as conversas dela.
- WHILE o filtro do olhinho está ligado the system SHALL aplicar "Recolher tudo" e "Expandir tudo" do mesmo jeito, aos projetos e worktrees cadastrados, visíveis ou não.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| COL-01 | P1: Worktree - alternar (AC 1-3) | T2, T4 | Implementing |
| COL-02 | P1: Worktree - padrão visível (AC 4, edge case 1) | T2, T4 | Implementing |
| COL-03 | P1: Worktree - dica (AC 5) | T2, T4 | Implementing |
| COL-04 | P1: Recolher tudo - rótulo (AC 1-2, 7) | T2, T4 | Implementing |
| COL-05 | P1: Recolher tudo - projetos (AC 3, 5, edge case 2) | T2, T4 | Implementing |
| COL-06 | P1: Recolher tudo - conversas (AC 4, 6) | T2, T4 | Implementing |
| COL-07 | P2: Lembrar o recolhido (AC 1-3) | T1, T4 | Implementing |
| COL-08 | P2: Atalho ⌘⇧E (AC 1-4) | T3, T5 | Implementing |

**Coverage:** 8 total, 0 mapped to tasks, 8 unmapped ⚠️

---

## Sources

- Mensagens do usuário em 2026-11-12: "quando clica na worktree precisa minimizar as conversas", "Precisa ter um botão no topo para mimizar tudo o que está listado ao lado de projetos"
- Mensagem do usuário em 2026-11-27: "do lado do botão de olhinho falta um para minimizar todos os chats e projetos"; respostas: "Projetos e conversas", "Botão + recolher worktree"; depois: "aprovo, e isso que falou que ficou de fora coloque no bolo,"
- `.specs/features/shortcuts/spec.md` - tabela de atalhos: "⌘⇧E | Recolher/expandir tudo"

---

## Success Criteria

- [ ] Uma worktree com 6 conversas ocupa uma linha depois de um clique.
- [ ] Um clique deixa a barra lateral só com as placas dos projetos.
- [ ] Reiniciar o app não desfaz nada do que foi recolhido.
