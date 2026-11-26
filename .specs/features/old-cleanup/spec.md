# Old Cleanup Specification

**Approved**: 2026-11-25 - user: "Aprovo"

## Problem Statement

Conversas e worktrees se acumulam em todos os projetos e só saem uma a uma. O pedido: "no canto superior direito um botão de uma lixeirinha que eu posso clicar e colocar para limpar todos os chats e worktrees criadas com mais de X tempo que eu configurar." Worktree com trabalho não salvo não pode sumir: "pula esses mas abre um modal com todos os que não foram apagados por esse motivo, e também gera uma notificação com botão clicável que redireciona para o chat em questão".

## Goals

- [ ] Um clique na lixeira do cabeçalho, com confirmação, limpa de todos os projetos as conversas e worktrees paradas há mais de X dias.
- [ ] Nenhum código não salvo se perde: worktrees com trabalho fora da branch principal ficam, aparecem num modal e geram uma notificação que leva ao chat delas.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Limpeza automática agendada | Pedido é um botão; a limpeza automática de worktrees mergeadas está em `merged-worktree-cleanup` (outra branch) |
| Forçar a remoção de worktree com alterações | Usuário: "pula esses" |
| Branch remota (`git push --delete`) | Operação remota |
| Apagar de vez, sem Lixeira, as conversas | Padrão do app é a Lixeira, restaurável |
| Remover a worktree principal do projeto | Nunca; só as conversas antigas dela saem |
| Limpar só o projeto aberto | Usuário: "Todos os projetos" |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Escopo | Todos os projetos cadastrados | Usuário: "Todos os projetos (Recomendado)" | y |
| Onde fica X | Preferência `cleanupDays` em Preferências (padrão 7), também editável no diálogo de confirmação, que salva o valor | Usuário: "Preferências + confirmação (Recomendado)" | y |
| Valores de X | Inteiro de 1 a 3650 dias | 0 apagaria tudo | y |
| "Mais de X dias" | Última atividade anterior a agora − X × 24 h; exatamente no limite fica | Pedido diz "mais de" | y |
| Atividade de uma conversa | `lastAt` do índice (o tempo mostrado no card) | Mesmo critério da barra lateral | y |
| Atividade de uma worktree | O mais recente entre: data do commit da ponta da branch, mtime do reflog do HEAD da worktree e `lastAt` da conversa mais recente dentro dela | Não muda com `git status`; muda a cada commit, checkout ou conversa | y |
| Conversas poupadas | Fixadas, com aba aberta, aguardando você e com nova resposta não lida | Mesmas proteções do rascunho `sidebar-collapse` | y |
| Conversas de worktree pulada | Ficam, para a notificação levar ao chat | O chat é o contexto do trabalho não salvo | y |
| Quando a worktree sai | Branch inteira na branch principal (`git merge-base --is-ancestor`), nenhuma alteração rastreada ou não rastreada fora do `.gitignore`, sem terminal do IAide aberto dentro, não travada, com branch | Usuário: "pula esses" (trabalho não salvo) | y |
| Branch principal | A escolhida no projeto (`principal-branch`); senão `refs/remotes/origin/HEAD`, `main`, `master`; sem nenhuma, nenhuma worktree do projeto sai. A detectada também nunca sai quando o usuário escolheu outra | Mesma regra de `merged-worktree-cleanup`; alinhado ao integrar a `main` | y |
| Branch da worktree removida | `git branch -d` (modo seguro), nunca na branch principal; se recusar, fica | Usuário: "Sim, se já está na main (Recomendado)" | y |
| Remoção da pasta | `git worktree remove` sem `--force` | Git recusa se algo mudou entre a prévia e a limpeza | y |
| Motivos para pular | "Alterações sem commit", "Commits fora da main", "Branch principal", "Contém outra worktree", "Terminal aberto", "Travada", "Sem branch" | Cada motivo é uma frase curta na lista | y |
| Notificação de worktree pulada | Só para trabalho não salvo ("Alterações sem commit", "Commits fora da main"); item na central e toast com "Abrir chat" | Usuário pediu notificação para "esse motivo" | y |
| Destino de "Abrir chat" | Conversa mais recente da worktree; sem conversa, abre a worktree | Pedido: "redireciona para o chat em questão" | y |
| Ícone | Lixeira (`Trash`) depois do botão do painel lateral, com rótulo "Limpar conversas e worktrees antigas" | O `Trash2` existente remove só a worktree aberta | y |

**Open questions:** none - all resolved or logged above.

Implicit-requirement sweep:
- **Input bounds:** X is 1–3650 (AC 2.7).
- **Partial failure:** CLEAN-03 AC 6 and edge cases.
- **Concurrency:** git refuses without `--force`, and the dialog reruns the preview.
- **State transitions:** a worktree goes only from listed to removed or skipped.
- **Auth, rate limits, observability and external dependencies:** N/A because it is local git and the local index only.

---

## User Stories

### P1: Botão e confirmação ⭐ MVP

**User Story**: Como usuário, quero uma lixeira no canto superior direito que mostra o que vai sair antes de limpar.

**Acceptance Criteria**:

1. The system SHALL mostrar no cabeçalho da worktree, à direita do botão do painel lateral, o botão "Limpar conversas e worktrees antigas" com ícone de lixeira.
2. WHEN o usuário aciona o botão THEN o sistema SHALL abrir um diálogo com o campo "Mais de X dias" preenchido com `cleanupDays`.
3. WHILE o diálogo está aberto o sistema SHALL listar as worktrees que vão sair e as que vão ficar com o motivo, e mostrar "{N} conversa(s) vão para a Lixeira".
4. WHEN o usuário muda o número de dias THEN o sistema SHALL refazer a prévia com o novo valor e salvá-lo em `cleanupDays`.
5. WHEN o usuário aciona "Limpar" THEN o sistema SHALL limpar exatamente o que a prévia mostrava, recalculado no momento da limpeza.
6. WHILE não há conversa nem worktree para sair o sistema SHALL desabilitar "Limpar".
7. IF o campo não é um inteiro de 1 a 3650 THEN o sistema SHALL mostrar "Informe um número inteiro de dias, de 1 a 3650" e desabilitar "Limpar".

**Independent Test**: Abrir a lixeira com X = 7: a prévia lista worktrees e conversas; mudar para 30: a lista encolhe.

---

### P1: Quais conversas saem ⭐ MVP

**User Story**: Como usuário, quero que só conversas paradas e que não precisam de mim vão para a Lixeira.

**Acceptance Criteria**:

1. The system SHALL selecionar conversas de todos os projetos cadastrados com última atividade anterior a agora − X dias.
2. The system SHALL poupar conversas fixadas.
3. The system SHALL poupar conversas com aba aberta na janela, mesmo com o processo do Claude encerrado.
4. The system SHALL poupar conversas aguardando você e com nova resposta não lida.
5. The system SHALL poupar conversas dentro de uma worktree que a limpeza pula.
6. WHEN a limpeza roda THEN o sistema SHALL mover os transcripts das conversas selecionadas para a Lixeira e tirá-las da barra lateral.

**Independent Test**: Uma conversa de 10 dias sai com X = 7; uma fixada da mesma idade fica.

---

### P1: Quais worktrees saem ⭐ MVP

**User Story**: Como usuário, quero que worktrees paradas e já na main saiam com a branch, sem perder código.

**Acceptance Criteria**:

1. The system SHALL selecionar worktrees não principais de todos os projetos com última atividade anterior a agora − X dias.
2. WHEN uma worktree selecionada tem a branch inteira na branch principal, nenhuma alteração, nenhum terminal aberto, não está travada e tem branch THEN o sistema SHALL removê-la com `git worktree remove` sem `--force`.
3. WHEN o sistema remove uma worktree THEN o sistema SHALL apagar a branch dela com `git branch -d`, e IF o git recusar THEN SHALL manter a branch.
4. IF uma worktree selecionada tem alteração rastreada ou não rastreada fora do `.gitignore` THEN o sistema SHALL mantê-la com o motivo "Alterações sem commit".
5. IF a ponta da branch não está na branch principal THEN o sistema SHALL mantê-la com o motivo "Commits fora da main".
6. IF há terminal do IAide aberto dentro, a worktree está travada ou está sem branch THEN o sistema SHALL mantê-la com o motivo "Terminal aberto", "Travada" ou "Sem branch".
7. IF `git worktree remove` falhar THEN o sistema SHALL mantê-la com o motivo "Alterações sem commit" e seguir com as demais.
8. The system SHALL nunca remover a worktree principal de um projeto.
9. IF outra worktree conhecida está dentro da pasta da worktree THEN o sistema SHALL mantê-la com o motivo "Contém outra worktree".
10. IF a branch da worktree é a branch principal do projeto THEN o sistema SHALL mantê-la com o motivo "Branch principal".
11. WHEN o projeto tem uma branch principal escolhida THEN o sistema SHALL medir o merge contra ela e manter, com o motivo "Branch principal", tanto ela quanto a branch detectada (`origin/HEAD`, `main`, `master`), sem apagar nenhuma das duas.

**Independent Test**: Duas worktrees de 10 dias, uma mergeada e limpa, outra com um arquivo alterado: a primeira some com a branch, a segunda fica com "Alterações sem commit".

---

### P1: Aviso do que ficou ⭐ MVP

**User Story**: Como usuário, quero ver o que não foi apagado e chegar direto ao chat do trabalho que ficou.

**Acceptance Criteria**:

1. WHEN a limpeza termina e alguma worktree selecionada ficou THEN o sistema SHALL abrir um modal listando cada uma com projeto, branch e motivo.
2. WHEN a limpeza termina THEN o modal SHALL mostrar quantas conversas foram para a Lixeira e quantas worktrees saíram.
3. WHEN uma worktree fica por "Alterações sem commit" ou "Commits fora da main" THEN o sistema SHALL criar uma notificação na central e um toast com o título "{worktree}: trabalho não salvo" e o botão "Abrir chat".
4. WHEN o usuário aciona "Abrir chat" na notificação ou no modal THEN o sistema SHALL abrir a conversa mais recente daquela worktree.
5. IF a worktree não tem conversa THEN "Abrir chat" SHALL abrir a worktree.
6. The system SHALL mostrar a notificação de worktree pulada sem o selo "Aguardando você".

**Independent Test**: Limpar com uma worktree alterada: o modal a lista; a notificação "Abrir chat" leva ao chat dela.

---

### P1: Preferência ⭐ MVP

**User Story**: Como usuário, quero configurar X em Preferências.

**Acceptance Criteria**:

1. The system SHALL oferecer em Preferências o campo "Limpar conversas e worktrees paradas há mais de" com unidade "dias", padrão 7.
2. IF o valor salvo está fora de 1–3650 ou não é número THEN o sistema SHALL usar o valor limitado ao intervalo, arredondado, ou 7.

**Independent Test**: Mudar para 30 em Preferências: a lixeira abre com 30.

---

## Edge Cases

- WHEN a última atividade é exatamente agora − X dias THEN o sistema SHALL não selecionar o item.
- IF um projeto não tem branch principal reconhecida THEN o sistema SHALL manter as worktrees dele com o motivo "Commits fora da main".
- IF mover um transcript para a Lixeira falha THEN o sistema SHALL seguir com os demais.
- IF a pasta de uma worktree já não existe THEN o sistema SHALL tratá-la como sem alterações e removê-la pelo git.
- IF o git não consegue ler o estado ou a regra de merge de uma worktree THEN o sistema SHALL mantê-la com o motivo "Alterações sem commit".

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| CLEAN-01 | P1: Botão e confirmação | Tasks | Verified |
| CLEAN-02 | P1: Quais conversas saem | Tasks | Verified |
| CLEAN-03 | P1: Quais worktrees saem | Tasks | Verified |
| CLEAN-04 | P1: Aviso do que ficou | Tasks | Verified |
| CLEAN-05 | P1: Preferência | Tasks | Verified |

**Coverage:** 5 total, 5 mapped to tasks, 0 unmapped

---

## Sources

- Conversa de 2026-11-25, com a captura do canto superior direito do cabeçalho da worktree (mostra onde fica o botão; não desenha tela nova).
- Respostas do usuário:
  - "Todos os projetos (Recomendado)"
  - "pula esses mas abre um modal com todos os que nao foram apagados por esse motivo, e tambem gera uma notificacao com botão clicável que redireciona para o chat em questão"
  - "Preferências + confirmação (Recomendado)"
  - "Sim, se já está na main (Recomendado)"
- Regras reaproveitadas:
  - `.specs/features/merged-worktree-cleanup/spec.md` (branch `feat/merged-worktree-cleanup`): branch principal, atividade e regra de mergeada.
  - Rascunho `.specs/features/sidebar-collapse/spec.md`: conversas poupadas.

---

## Success Criteria

- [ ] Uma limpeza nunca remove uma worktree com trabalho fora da branch principal.
- [ ] Todo trabalho pulado chega ao usuário pelo modal e por uma notificação que abre o chat.
