# Context Menus Specification

**Approved**: 2026-11-03 - user: "User has approved your plan." (plan-mode approval of the combined plan, after selecting all four groups: "Conteúdo do terminal, Projeto e worktree sidebar, Aba de terminal ampliada, Listas (sessões/decisões/timeline)")

## Problem Statement

No iaIDE o botão direito só funciona na aba do terminal (fechar) e na conversa da barra lateral. Ações frequentes - copiar/colar no terminal, abrir a pasta no editor, copiar branch, reiniciar um terminal, copiar a resposta do Claude - exigem caçar botões ou atalhos. Menus de contexto onde o usuário já está apontando reduzem esse caminho.

## Goals

- [ ] Botão direito em terminal, aba, projeto, worktree, conversa, card "Em andamento", decisão e mensagem da timeline abre um menu com as ações daquele item.
- [ ] Cada item do menu faz exatamente o que o botão ou atalho equivalente já faz.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Ações git novas (commit, push, diff, apagar branch) | Não existem IPCs; seria outra feature |
| Renomear projeto ou demanda | Não existe IPC de rename para eles |
| Renomear conversa pelas listas do inspector/visão geral | Só a barra lateral tem edição inline; Electron não tem `prompt()` |
| Menu de aplicação (barra de menus do macOS) | Não pedido |
| Atalhos de teclado novos | Menus só exibem ações; atalhos existentes continuam |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Tipo de menu | Menu nativo do sistema via `menu:popup`, agora com submenus e marcação | Padrão já usado no app; visual do macOS | y |
| "Mostrar pasta no Finder" | Reusa `shell:open` com `finder` (abre a pasta) | Já existe; evita IPC novo | y |
| Confirmação ao remover projeto pelo menu | Diálogo nativo "Remover <projeto> do IAide?" (novo IPC `dialog:confirm`) | Ação destrutiva pede confirmação; o clique duplo do ícone não serve no menu | y |
| Remover worktree pelo menu | Abre o mesmo diálogo "Remover worktree" do cabeçalho | Mesma regra de alterações sem commit | y |
| Reiniciar terminal | Encerra o PTY e abre outro na mesma pasta: shell → shell; Claude com sessão → retoma a sessão; Claude sem sessão → novo Claude | Mantém a conversa | y |
| Item que não se aplica | Fica visível e desabilitado (ex.: Copiar sem seleção); itens de sessão só aparecem em abas Claude com sessão | Padrão do menu do chat já existente | y |
| Colar | Lê a área de transferência e cola no terminal como colagem (bracketed paste) | Mesmo comportamento do Cmd+V | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Menu do conteúdo do terminal ⭐ MVP

**User Story**: Como usuário, quero clicar com o botão direito dentro do terminal para copiar, colar, limpar e interromper.

**Why P1**: É o lugar onde mais se clica.

**Acceptance Criteria**:

1. WHEN o usuário clica com o botão direito no terminal THEN o sistema SHALL mostrar, nesta ordem: "Copiar", "Colar", "Selecionar tudo", "Limpar", separador, "Interromper (Ctrl+C)", separador, "Copiar caminho", "Abrir pasta no Finder", separador, "Fechar terminal".
2. IF não há texto selecionado no terminal THEN "Copiar" SHALL ficar desabilitado.
3. IF o processo do terminal já terminou THEN "Interromper (Ctrl+C)" SHALL ficar desabilitado.
4. WHEN o usuário escolhe "Copiar" THEN o sistema SHALL copiar a seleção para a área de transferência.
5. WHEN o usuário escolhe "Colar" THEN o sistema SHALL colar o texto da área de transferência no terminal.
6. WHEN o usuário escolhe "Interromper (Ctrl+C)" THEN o sistema SHALL enviar `\x03` ao processo.
7. WHEN o usuário escolhe "Limpar" THEN o sistema SHALL limpar a tela e o histórico do terminal.

**Independent Test**: Selecionar texto no shell, botão direito › Copiar, botão direito › Colar e ver o texto no prompt.

---

### P1: Menus de projeto e worktree na barra lateral ⭐ MVP

**User Story**: Como usuário, quero abrir, copiar e gerenciar projetos e demandas pelo botão direito.

**Why P1**: Hoje essas ações estão escondidas em ícones que só aparecem no hover ou no cabeçalho.

**Acceptance Criteria**:

1. WHEN o usuário clica com o botão direito no nome de um projeto THEN o sistema SHALL mostrar: "Nova demanda…", separador, "Abrir em" (submenu "Finder", "VS Code", "Cursor"), "Copiar caminho", "Cor" (submenu com as 8 cores e "Sem cor"), separador, "Recolher" ou "Expandir", separador, "Remover do IAide…".
2. WHILE o projeto tem uma cor do catálogo o submenu "Cor" SHALL mostrar essa cor marcada; WHILE não tem cor, "Sem cor" SHALL aparecer marcado.
3. WHEN o usuário escolhe "Remover do IAide…" THEN o sistema SHALL pedir confirmação e só remover após "Remover".
4. WHEN o usuário clica com o botão direito numa demanda (worktree) THEN o sistema SHALL mostrar: "Novo Claude", "Novo shell", separador, "Abrir em" (submenu), "Copiar branch", "Copiar caminho", separador, "Fechar terminais", "Apagar conversas…", "Remover worktree…".
5. IF a worktree não tem branch (HEAD destacado) THEN "Copiar branch" SHALL ficar desabilitado.
6. IF a worktree não tem terminais abertos THEN "Fechar terminais" SHALL ficar desabilitado.
7. IF a worktree é a principal do repositório THEN "Remover worktree…" SHALL ficar desabilitado.
8. WHEN o usuário escolhe "Remover worktree…" THEN o sistema SHALL abrir o diálogo "Remover worktree" do cabeçalho.

**Independent Test**: Botão direito numa demanda › Abrir em › Finder abre a pasta; › Copiar branch copia o nome da branch.

---

### P2: Aba de terminal ampliada

**User Story**: Como usuário, quero abrir, reiniciar e inspecionar terminais pela aba.

**Why P2**: A aba já tem menu; isto amplia.

**Acceptance Criteria**:

1. WHEN o usuário clica com o botão direito numa aba THEN o sistema SHALL mostrar: "Novo Claude", "Novo shell", separador, "Reiniciar", "Limpar", separador, [itens de sessão], "Fechar", "Fechar os outros", separador, "Fechar os da esquerda", "Fechar os da direita", separador, "Fechar todos".
2. WHERE a aba é um Claude com sessão os itens de sessão SHALL ser: "Copiar ID da sessão", "Ver detalhes", "Fixar no topo" ou "Desafixar", "Mostrar transcript no Finder", seguidos de separador; WHERE a aba é shell ou Claude sem sessão eles SHALL ser omitidos.
3. WHEN o usuário escolhe "Reiniciar" THEN o sistema SHALL encerrar o terminal e abrir outro na mesma pasta: shell em shell; Claude com sessão retomando a sessão; Claude sem sessão como novo Claude.
4. The system SHALL manter as regras de habilitação existentes de "Fechar os outros/da esquerda/da direita".

**Independent Test**: Botão direito numa aba Claude › Reiniciar e ver a mesma conversa retomada.

---

### P2: Listas: conversas, cards, decisões e timeline

**User Story**: Como usuário, quero as mesmas ações de conversa onde quer que ela apareça, e copiar/fixar o que o Claude respondeu.

**Why P2**: Consistência; o menu da conversa já existe na barra lateral.

**Acceptance Criteria**:

1. WHEN o usuário clica com o botão direito numa linha da lista de conversas (inspector ou visão geral) ou num card "Em andamento" THEN o sistema SHALL mostrar o menu da conversa da barra lateral sem "Renomear…".
2. The system SHALL usar, na barra lateral, o mesmo menu da conversa de antes: "Ir para a aba"/"Retomar conversa", "Ver detalhes", separador, "Fixar no topo"/"Desafixar", "Renomear…", separador, "Copiar ID da sessão", "Copiar comando para retomar", "Mostrar transcript no Finder", separador, "Fechar aba", "Apagar conversa…".
3. WHEN o usuário clica com o botão direito numa decisão THEN o sistema SHALL mostrar: "Abrir conversa" (quando a tela permite abrir), "Copiar texto", "Abrir link" (só em PR), e "Desafixar" (só em decisão fixada).
4. WHEN o usuário clica com o botão direito numa mensagem do assistente na timeline THEN o sistema SHALL mostrar "Copiar texto" e "Fixar como decisão".
5. WHEN o usuário clica com o botão direito numa mensagem do usuário, pensamento ou ferramenta na timeline THEN o sistema SHALL mostrar "Copiar texto", e "Ver subagent" quando a ferramenta abriu um subagent.
6. WHEN o usuário escolhe "Copiar texto" THEN o sistema SHALL copiar o texto completo do item.

**Independent Test**: Na timeline de uma conversa, botão direito numa resposta › Copiar texto, colar num editor e ver o markdown completo.

---

## Edge Cases

- WHEN o usuário fecha o menu sem escolher THEN o sistema SHALL resolver a escolha como nenhuma e não executar ação.
- WHEN uma ação de conversa (abrir, detalhes, copiar comando, apagar) roda para uma conversa dentro de uma worktree aninhada na principal THEN o sistema SHALL usar a worktree mais profunda que contém a pasta da conversa.
- WHEN o usuário escolhe um item de submenu THEN o sistema SHALL resolver a escolha com o id desse item.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| MENU-01 | P1: Conteúdo do terminal | Tasks | Verified |
| MENU-02 | P1: Projeto e worktree | Tasks | Verified |
| MENU-03 | P2: Aba de terminal | Tasks | Verified |
| MENU-04 | P2: Listas | Tasks | Verified |

**Coverage:** 4 total, 4 mapped to tasks, 0 unmapped

---

## Sources

- Conversa de 2026-11-03: grupos escolhidos no AskUserQuestion; plano aprovado em `~/.claude/plans/quero-que-tenha-a-eager-rain.md`.

---

## Success Criteria

- [ ] Toda superfície listada responde ao botão direito com um menu.
- [ ] Nenhuma ação do menu diverge do botão equivalente.
