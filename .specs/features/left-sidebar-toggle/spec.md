# Left Sidebar Toggle Specification

**Approved**: 2026-11-25 - user: "User has approved your plan." (plan-mode approval of `~/.claude/plans/quero-que-o-chat-dynamic-scott.md`, after choosing "Botão + ⌘B, lembra estado (Recomendado)")

## Problem Statement

O painel direito (inspetor) tem um botão para esconder e mostrar. A barra lateral esquerda não tem. Com o terminal e o inspetor abertos, o usuário perde largura útil e não consegue recolher a barra esquerda.

## Goals

- [ ] Esconder e mostrar a barra lateral esquerda com um clique ou com ⌘B.
- [ ] O estado escolhido continua depois de reabrir o app.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Apagar a pasta da worktree ao removê-la | Usuário desistiu ("então deixa"); a remoção já roda `git worktree remove` |
| Menu da aplicação e outros atalhos | Há um rascunho de spec de atalhos separado; aqui só ⌘B |
| Barra recolhida em modo só-ícones | Pedido é "a mesma coisa" do painel direito, que some por inteiro |
| Lembrar a largura da barra | O painel direito também não lembra |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Atalho | ⌘B no macOS, Ctrl+B nos outros sistemas; Shift ou Option junto não dispara | Escolha do usuário; padrão de editores | y |
| Onde fica o botão de mostrar | Ao lado dos semáforos do macOS, no topo da área principal, em todas as telas | Com a barra escondida não há outro lugar comum a todas as telas | y |
| Estado salvo | Preferência `showSidebar`, padrão ligado | Mesmo modelo de `showInspector` | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Recolher a barra lateral esquerda ⭐ MVP

**User Story**: Como usuário, quero esconder a barra lateral esquerda para dar mais espaço ao terminal e ao inspetor.

**Why P1**: É o pedido.

**Acceptance Criteria**:

1. WHEN o usuário aciona "Esconder barra lateral" no topo da barra THEN o sistema SHALL esconder a barra lateral esquerda e a área principal SHALL ocupar a largura liberada.
2. WHILE a barra lateral está escondida o sistema SHALL mostrar o botão "Mostrar barra lateral" ao lado dos semáforos do macOS, em todas as telas.
3. WHEN o usuário aciona "Mostrar barra lateral" THEN o sistema SHALL mostrar a barra lateral de novo.
4. WHEN o usuário pressiona ⌘B (Ctrl+B fora do macOS) sem Shift nem Option THEN o sistema SHALL alternar a barra lateral entre escondida e visível.
5. IF Shift ou Option está pressionado junto com ⌘B, ou a tecla não é B THEN o sistema SHALL não alternar a barra lateral.
6. WHILE a barra lateral está escondida o título dos cabeçalhos das telas SHALL começar depois dos semáforos e do botão "Mostrar barra lateral".
7. The system SHALL começar com a barra lateral visível e, WHEN o app reabre, SHALL restaurar o último estado escolhido.

**Independent Test**: Clicar "Esconder barra lateral", ver a área principal ocupar a janela, pressionar ⌘B e ver a barra voltar.

---

## Edge Cases

- IF as preferências salvas não têm `showSidebar` THEN o sistema SHALL mostrar a barra lateral.
- WHEN o foco está no terminal e o usuário pressiona ⌘B THEN o sistema SHALL alternar a barra lateral.
- WHILE o usuário segura ⌘B o sistema SHALL alternar a barra lateral uma vez só, ignorando a repetição automática da tecla.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| SIDE-01 | P1: Recolher a barra lateral esquerda | Execute | Verified |

**Coverage:** 1 total, 1 mapped to tasks, 0 unmapped

---

## Sources

- Conversa de 2026-11-25: pedido "preciso de um botão para minimizar a barra lateral esquerda, já que a direita já tem" e a escolha "Botão + ⌘B, lembra estado (Recomendado)".
- Plano aprovado: `~/.claude/plans/quero-que-o-chat-dynamic-scott.md`.
- Padrão existente: `src/renderer/src/features/worktree/WorktreeView.tsx` (`showInspector`, `PanelRightClose`/`PanelRightOpen`).

---

## Success Criteria

- [ ] A barra lateral esquerda some e volta pelo botão e por ⌘B, e o estado sobrevive a reabrir o app.

---

## Checks

**Mutations**: 3
**Build**: `npm run typecheck`; `npm run build`

**C1** - "Esconder barra lateral" hides the left sidebar and the main area takes its width (SIDE-01, AC 1)
Proof: walk - click "Esconder barra lateral": sidebar gone, main view starts at the window's left edge

**C2** - While hidden, "Mostrar barra lateral" shows next to the traffic lights on every view (SIDE-01, AC 2)
Proof: walk - sidebar hidden on Visão geral, Preferências and a worktree: the button sits right of the traffic lights on each

**C10** - Hidden: no sidebar panel, the show button renders and headers are inset; shown: the reverse (SIDE-01, AC 2)
Proof: `npx vitest run tests/shortcuts.test.ts -t "hidden layout shows the button and insets headers"`

**C11** - The toggle flips `showSidebar` both ways and keeps every other preference (SIDE-01, AC 3)
Proof: `npx vitest run tests/shortcuts.test.ts -t "toggle flips the sidebar both ways and keeps the rest"`

**C12** - Holding ⌘B toggles once (edge cases)
Proof: `npx vitest run tests/shortcuts.test.ts -t "other combinations do not toggle"`

**C3** - "Mostrar barra lateral" brings the sidebar back (SIDE-01, AC 3)
Proof: walk - click "Mostrar barra lateral": sidebar visible again

**C4** - ⌘B (Ctrl+B off macOS) without Shift/Option toggles the sidebar (SIDE-01, AC 4)
Proof: `npx vitest run tests/shortcuts.test.ts -t "cmd b toggles the sidebar"`

**C5** - Shift or Option with ⌘B, or another key, does not toggle (SIDE-01, AC 5)
Proof: `npx vitest run tests/shortcuts.test.ts -t "other combinations do not toggle"`

**C6** - Headers start after the traffic lights and the show button while hidden (SIDE-01, AC 6)
Proof: walk - sidebar hidden: the worktree title and the Preferências title start right of the show button

**C7** - Sidebar visible by default; the chosen state survives a relaunch (SIDE-01, AC 7)
Proof: `npx vitest run tests/shortcuts.test.ts -t "sidebar visible by default and saved state kept"`

**C8** - Stored prefs without `showSidebar` show the sidebar (edge cases)
Proof: `npx vitest run tests/shortcuts.test.ts -t "sidebar visible by default and saved state kept"`

**C9** - ⌘B with the terminal focused toggles the sidebar (edge cases)
Proof: walk - click into a terminal, press ⌘B: sidebar toggles

## Handoff

**Dispatched:** Verifier over `cfb6e6b..HEAD` after `docs(left-sidebar-toggle): record proofs`
**Walked:** 2026-11-25, built app from this worktree (`npm run build`, `ELECTRON_RENDERER_URL` unset) with `IAIDE_USER_DATA=/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/a1bd6b95-44a6-4a2c-8c58-85ebe0e7aa1b/scratchpad/sidebar-walk/profile` and an `IAIDE_DRIVER` script, window 1280x800. Click "Esconder barra lateral": sidebar gone, `main` left edge 0, Visão geral title at 112px after "Mostrar barra lateral" (`/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/a1bd6b95-44a6-4a2c-8c58-85ebe0e7aa1b/scratchpad/sidebar-walk/02-hidden-overview.png`). Preferências and worktree `feat/sidebar-toggle` hidden: show button at the top left, header inset 112px (`03-hidden-preferences.png`). Click "Mostrar barra lateral": sidebar back (`05-shown-again.png`). Shell tab opened, `.xterm-helper-textarea` focused, ⌘B: hidden (`06-cmdb-terminal-hidden.png`); ⌘B again: shown; Shift+⌘B: no change. ⌘B to hidden, quit, relaunch with the same profile: starts hidden (`07-relaunch.png`). Traffic lights are not in `capturePage` images; the button sits at left 78px, past them.
