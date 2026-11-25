# Merged Worktree Cleanup Specification

**Approved**: 2026-11-25 - user: "sim"

## Problem Statement

Sessões do Claude criam worktrees com `git worktree add` (pastas `../iaIDE-*`), fora do iaIDE. A limpeza automática que existe (`WorktreeService.sweep`, `src/main/services/git.ts`) só apaga worktrees "temporárias" criadas pelo próprio iaIDE, então as outras se acumulam depois do merge: em 2026-11-25 havia 4 assim, todas mergeadas e limpas, apagadas à mão. O pedido: o iaIDE deve limpar sozinho as worktrees já mergeadas ("sim" à proposta de "limpar sozinho worktrees criadas fora dele que estejam limpas e já mergeadas na main").

## Goals

- [ ] Worktree cuja branch já está inteira na branch principal, limpa e parada há 1 h some sozinha, com a branch.
- [ ] Nenhuma worktree de trabalho em andamento é apagada.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Worktrees com alterações sem commit, mesmo mergeadas | Perderia trabalho; `git worktree remove` sem `--force` recusa de qualquer jeito |
| Apagar branches sem worktree | Pedido é sobre worktrees |
| Apagar a worktree principal do repo | Nunca |
| Botão "limpar agora" ou tela de configuração | Não pedido; a limpeza é automática |
| Branch remota (`git push --delete`) | Operação remota; fora do pedido |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Quais worktrees | Todas menos a principal: criadas fora do iaIDE e demandas do iaIDE | Usuário: "Todas, menos a principal (Recommended)" | y |
| Proteção de sessão recém-iniciada | A branch precisa ter ao menos 1 commit próprio (o reflog da branch tem mais de uma entrada) e a worktree precisa estar parada há 1 h | Usuário: "Branch com commit próprio + 1h parada (Recommended)" | y |
| Branch | Apagar com `git branch -d` (modo seguro) | Usuário: "Sim, branch -d (Recommended)" | y |
| Aviso | Um item na central de notificações por limpeza, sem toast, banner do sistema nem som | Usuário: "Item na central de notificações" | y |
| "Mergeada" | O commit da ponta da branch é ancestral da branch principal (`git merge-base --is-ancestor <branch> <principal>`) | Cobre merge, fast-forward e rebase+ff; squash-merge não é detectável e a worktree fica | y |
| Branch principal | `refs/remotes/origin/HEAD` quando existe; senão `main`; senão `master`; sem nenhuma, nada é limpo | Este repo não tem `origin/HEAD` (conferido) e usa `main` | y |
| "Parada há 1 h" | A última atividade é o mais recente entre a data da commit da ponta e o mtime do reflog do HEAD da worktree (`<gitdir>/logs/HEAD`) | Não muda com `git status` (que o iaIDE roda o tempo todo); muda a cada commit, checkout ou reset | y |
| Quando roda | Ao abrir o app, ao fechar um terminal (como hoje) e a cada 15 min | Worktrees de fora mudam sem o iaIDE saber | y |
| Terminal aberto | Worktree com terminal do iaIDE aberto dentro nunca é apagada | Regra que o `sweep` já usa | y |
| Worktree travada (`locked`) ou em detached HEAD | Nunca é apagada | `locked` é pedido explícito de manter; sem branch não há o que checar | y |
| Demandas "temporárias" | Seguem a regra atual (apagam assim que limpas e sem terminal), sem exigir merge | Comportamento existente e aprovado; esta feature só acrescenta | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Limpar worktrees mergeadas ⭐ MVP

**User Story**: Como usuário do iaIDE, quero que worktrees já mergeadas sumam sozinhas para a barra lateral e o disco não acumularem lixo.

**Acceptance Criteria**:

1. WHEN uma varredura roda e uma worktree não principal tem branch com commit próprio, ponta contida na branch principal, nenhuma alteração (rastreada ou não rastreada fora do `.gitignore`), nenhum terminal do iaIDE aberto dentro e última atividade há 1 h ou mais THEN o sistema SHALL removê-la com `git worktree remove` sem `--force`.
2. WHEN o sistema remove uma worktree assim THEN o sistema SHALL apagar a branch dela com `git branch -d`.
3. IF `git branch -d` recusa a branch THEN o sistema SHALL manter a branch e seguir com as demais worktrees.
4. IF a worktree tem alguma alteração sem commit THEN o sistema SHALL mantê-la.
5. IF a ponta da branch não está contida na branch principal THEN o sistema SHALL mantê-la.
6. IF o reflog da branch tem só a entrada de criação (nenhum commit próprio) THEN o sistema SHALL mantê-la.
7. IF a última atividade foi há menos de 1 h THEN o sistema SHALL mantê-la.
8. IF há um terminal do iaIDE aberto dentro da worktree THEN o sistema SHALL mantê-la.
9. IF a worktree é a principal, está `locked` ou em detached HEAD THEN o sistema SHALL mantê-la.
10. IF o repositório não tem `origin/HEAD`, `main` nem `master` THEN o sistema SHALL não remover nenhuma worktree desse repositório.
11. The system SHALL rodar a varredura ao abrir o app, ao fechar um terminal e a cada 15 minutos.
12. WHEN uma worktree é removida THEN a barra lateral SHALL deixar de mostrá-la sem recarregar o app.

**Independent Test**: Criar com `git worktree add` uma worktree com uma commit, fazer merge na `main`, envelhecer o reflog do HEAD para 2 h atrás, disparar a varredura: pasta e branch somem e a barra lateral atualiza.

### P1: Aviso na central de notificações ⭐ MVP

**User Story**: Como usuário, quero saber o que foi limpo sem ser interrompido.

**Acceptance Criteria**:

1. WHEN uma varredura remove uma ou mais worktrees THEN o sistema SHALL pôr um item na central de notificações por worktree removida, com o título do projeto e o texto "Worktree <branch> removida (já estava na <principal>)".
2. The system SHALL não mostrar toast, banner do sistema, salto do Dock nem som para esse item.
3. WHEN o usuário clica nesse item THEN o sistema SHALL marcá-lo como lido sem abrir conversa.
4. WHILE a preferência da central de notificações está desligada o sistema SHALL não registrar o item.

**Independent Test**: Depois da limpeza acima, o sino mostra o item com o texto, sem toast nem som.

---

## Edge Cases

- IF `git worktree remove` falha THEN o sistema SHALL manter a branch, não criar item na central e seguir com as demais.
- IF a pasta da worktree já não existe no disco (`prunable`) THEN o sistema SHALL removê-la do registro do git com `git worktree prune` sem tocar na branch.
- The system SHALL nunca usar `--force` em `git worktree remove` nem `-D` em `git branch`.
- WHEN duas varreduras coincidem THEN o sistema SHALL rodá-las uma depois da outra (fila existente `sweeping`).

---

## Edge Cases do Verifier

Requirement MWC-04, appended after verification; the criteria above stay as approved.

1. IF a worktree tem um arquivo não rastreado fora do `.gitignore` THEN o sistema SHALL mantê-la, mesmo com `status.showUntrackedFiles=no` na configuração do git.
2. IF alguma commit do reflog da branch (`git reflog show refs/heads/<branch>`) ou do reflog do HEAD da worktree não está contida na branch principal THEN o sistema SHALL mantê-la. Commits descartadas com `reset --hard`, trocadas por `commit --amend` ou reescritas por rebase contam como fora da principal: essa worktree fica.
3. IF o reflog do HEAD da worktree não tem nenhuma entrada cujo assunto (`%gs`) começa com `commit` (`commit:`, `commit (amend):`, `commit (merge):`...) apontando para uma commit que o reflog da branch também tem THEN o sistema SHALL mantê-la. Regra escolhida: só conta commit feita na branch dentro desta worktree. Criação, fast-forward (`merge --ff-only main`), reset e uma branch antiga já mergeada aberta de novo numa worktree nova (`git worktree add <dir> <branch>`) sem commit nova não contam, e a worktree fica.
4. The system SHALL contar a última atividade também a partir do momento em que a ponta da branch entrou na branch principal: percorrendo o reflog da principal da entrada mais nova para a mais antiga, a hora da entrada mais antiga da sequência que já contém a ponta (a última vez que ela entrou). Sem entrada que a contenha, valem só a commit da ponta e o reflog do HEAD da worktree.
5. WHEN uma varredura remove uma worktree enquanto nenhuma janela escuta (antes de a janela abrir e carregar, ou com a janela do macOS fechada) THEN o sistema SHALL guardar o item no main e entregá-lo à central uma vez, quando a próxima janela carregar, guardando no máximo os 50 mais novos.
6. IF `IAIDE_SWEEP_MS` está ausente, não é um número ou não é positivo THEN o sistema SHALL varrer a cada 15 minutos.
7. IF `IAIDE_SWEEP_MS` é positivo e menor que 1000 THEN o sistema SHALL varrer a cada 1000 ms.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| MWC-01 | P1: Limpar worktrees mergeadas | Tasks | Pending |
| MWC-02 | P1: Aviso na central de notificações | Tasks | Pending |
| MWC-03 | Edge Cases | Tasks | Pending |
| MWC-04 | Edge Cases do Verifier | Execute | Pending |

---

## Sources

- Pedido e respostas do usuário no chat de 2026-11-25.
- `src/main/services/git.ts` `WorktreeService.sweep` e `list`; `src/main/index.ts` `sweepWorktrees`.
- `src/shared/attention.ts` (`AttentionItem`, `routeAttention`), `src/renderer/src/features/notifications/*`.

---

## Success Criteria

- [ ] Zero worktrees mergeadas e paradas há mais de 1 h acumuladas.
- [ ] Zero worktrees com trabalho em andamento apagadas.
