# Links and Input Specification

**Approved**: 2026-11-25 - user: "Hoje não está sendo possível abrir os links que aparecem no chat por dentro da aplicação iaIDE. Preciso que isso seja ajustado. E também não funciona C cedilha e alguns caracteres especiais. Ajuste isso também. Faça aí um worktree separado"

## Problem Statement

Links dentro do app parecem clicáveis mas não abrem nada: no terminal, os hyperlinks que o Claude Code emite (OSC 8) passam pelo handler padrão do xterm, que chama `confirm()` e abre uma janela vazia que o app bloqueia (reproduzido em 2026-11-25 num harness com xterm 6: URL em texto puro abre, OSC 8 não, com e sem mouse tracking); no Markdown do detalhe de sessão e das decisões, o `<a>` não tem handler. No terminal, "ç" não sai: com `macOptionIsMeta` ligado, Option+C vira `ESC c`, e o shell do pty roda sem locale UTF-8 quando o app abre pelo Finder.

## Goals

- [ ] Todo link http(s) clicado no app abre no navegador padrão.
- [ ] "ç", "Ç" e letras acentuadas digitadas no terminal chegam ao Claude e ao shell como digitadas.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Abrir links `file://` ou caminhos locais no editor | Não pedido; risco de abrir executáveis |
| Desligar `macOptionIsMeta` por completo | Quebraria Option+←/→ e atalhos Meta do shell e do Claude |
| Preferência para escolher o comportamento da tecla Option | Não pedido |
| Campos de texto fora do terminal | Usam o input nativo do Chromium, que já aceita "ç" |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Esquemas que abrem | `http:`, `https:` e `mailto:`; os demais são ignorados | Mantém a lista atual de `shell:openUrl` e acrescenta e-mail; nunca `file:`/`javascript:` | y |
| Clique em link no Markdown | Abre no navegador; a janela do app não navega | Uma navegação da janela trocaria o app pela página | y |
| Navegação da janela para fora do app | Bloqueada; se for http(s), abre no navegador | Defesa para qualquer `<a>` sem handler | y |
| Option + tecla que gera "ç" ou "Ç" | Envia a letra; todas as outras combinações de Option seguem como Meta | Teclado do usuário é "Brazilian - Pro" (base US): Option+C = ç. Mandar qualquer letra de Option quebraria Option+P (π) e Option+T (†), atalhos Meta do Claude Code | y |
| Locale do pty | Se nenhum de `LC_ALL`, `LC_CTYPE`, `LANG` tem UTF-8, define `LANG=en_US.UTF-8`; um valor UTF-8 existente fica | App aberto pelo Finder herda ambiente sem locale | y |
| Acentos por tecla morta (´ + e, ~ + a) | Seguem pela composição do xterm, sem mudança | Já funcionam por composição; verificados na caminhada | y |

**Open questions:** none - all resolved or logged above.

Remaining implicit-requirement dimensions (persistence, auth, rate limits, concurrency, expiry) N/A for this scope: input handling and link routing in one window.

---

## User Stories

### P1: Links abrem no navegador ⭐ MVP

**User Story**: Como usuário, quero clicar num link no terminal ou num texto do app e vê-lo no navegador.

**Why P1**: Pedido direto; hoje nada abre.

**Acceptance Criteria**:

1. WHEN o usuário clica num hyperlink OSC 8 http(s) no terminal THEN the system SHALL abrir a URL no navegador padrão.
2. WHEN o usuário clica numa URL http(s) em texto puro no terminal THEN the system SHALL abrir a URL no navegador padrão.
3. WHEN o usuário clica num link http(s) ou mailto no Markdown do detalhe de sessão ou das decisões THEN the system SHALL abrir o link no app padrão do sistema e manter a janela do iaIDE na mesma tela.
4. IF o link tem esquema fora de http, https e mailto THEN the system SHALL não abrir nada.
5. IF a janela do app tenta navegar para uma URL fora do app THEN the system SHALL cancelar a navegação e abrir a URL no navegador quando for http(s).

**Independent Test**: Pedir ao Claude para imprimir uma URL; clicar abre o navegador.

---

### P1: "ç" e acentos no terminal ⭐ MVP

**User Story**: Como usuário, quero digitar "ação" no terminal e ver "ação".

**Why P1**: Pedido direto.

**Acceptance Criteria**:

1. WHEN o usuário digita Option+C no terminal THEN the system SHALL enviar "ç" ao processo.
2. WHEN o usuário digita Option+Shift+C no terminal THEN the system SHALL enviar "Ç" ao processo.
3. WHEN o usuário digita Option+P ou Option+T THEN the system SHALL manter o comportamento Meta atual (ESC p, ESC t).
4. WHEN o usuário digita Option+← ou Option+→ THEN the system SHALL manter o comportamento Meta atual.
5. WHEN o usuário digita Option com uma tecla que gera caractere ASCII ou tecla morta THEN the system SHALL manter o comportamento Meta atual.
6. IF o ambiente do app não define locale UTF-8 THEN the system SHALL abrir o pty com `LANG=en_US.UTF-8`.
7. WHERE o ambiente do app já define um locale UTF-8 the system SHALL mantê-lo no pty.

**Independent Test**: Num shell do app aberto pelo Finder, `echo ação` mostra "ação"; `locale` mostra UTF-8.

---

## Edge Cases

- IF `LC_ALL` ou `LC_CTYPE` está definido sem UTF-8 (ex.: `C`) THEN the system SHALL removê-lo e manter `LANG` se for UTF-8, ou definir `LANG=en_US.UTF-8` se não for.
- IF a URL do link é vazia THEN the system SHALL não abrir nada.
- WHEN a janela tenta navegar para um link mailto com endereço THEN the system SHALL cancelar a navegação e abri-lo no app de e-mail (achado do Verifier em 2026-11-25: AC 5 só falava de http(s), a regra de esquemas aceita mailto).

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| LNK-01 | P1: Links - esquemas aceitos (AC 4, edge case 2) | Tasks | Pending |
| LNK-02 | P1: Links - terminal (AC 1-2) | Tasks | Pending |
| LNK-03 | P1: Links - Markdown (AC 3) | Tasks | Pending |
| LNK-04 | P1: Links - navegação da janela (AC 5) | Tasks | Pending |
| LNK-05 | P1: Links - mailto na navegação da janela (edge case 3) | Tasks | Verified |
| INP-01 | P1: Teclado - Option+C gera ç/Ç (AC 1-2) | Tasks | Pending |
| INP-02 | P1: Teclado - Meta preservado (AC 3-5) | Tasks | Pending |
| INP-03 | P1: Teclado - locale do pty (AC 6-7, edge case 1) | Tasks | Pending |

**Coverage:** 8 total, 0 mapped to tasks, 7 unmapped ⚠️

---

## Sources

- Mensagem do usuário em 2026-11-12: "todos os links que está tendo dentro da aplicação não estou conseguindo clicar. Na verdade dá para clicar, só que ele não redireciona... não está pegando C cedilha"
- `src/renderer/src/features/terminal/registry.ts` (`macOptionIsMeta: true`, `WebLinksAddon`), `src/main/services/pty.ts` (env sem locale), `src/main/index.ts` (`setWindowOpenHandler`)

---

## Success Criteria

- [ ] Nenhum clique em link http(s) fica sem resposta.
- [ ] "ação" digitado com Option+C ou teclado ABNT2 chega igual no Claude e no shell.
