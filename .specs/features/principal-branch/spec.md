# Principal Branch Specification

**Approved**: 2026-11-26 - user: "aprovado"

## Problem Statement

O selo "principal" da barra lateral marca a pasta raiz do repositório (a primeira worktree do `git worktree list`), não a branch principal do projeto. No Coinzz a raiz está em `fix/security-bola-public-links`, então essa branch aparece no topo como "principal", enquanto a principal de verdade, `master`, não aparece em lugar nenhum. A branch principal varia por projeto (o `origin/HEAD` do Coinzz aponta para `staging`), então precisa ser escolhida pelo usuário.

## Goals

- [ ] O usuário escolhe, por projeto, qual branch é a principal, e a escolha sobrevive a reiniciar o app.
- [ ] A linha da branch principal fica no topo da lista do projeto, com o selo "principal", esteja ela aberta numa pasta ou não.
- [ ] A limpeza automática de worktrees mede "já mesclada" contra a mesma branch principal mostrada na barra lateral.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Tela de configurações do projeto | O usuário escolheu um item no menu do projeto que abre um diálogo |
| Escolher uma branch remota (`origin/x`) como principal | A limpeza compara `refs/heads/<principal>`; uma branch só remota não tem essa ref |
| Usar a branch principal como base padrão da "Nova demanda" | Não pedido; o campo base continua como está |
| Mudar a pasta de "Novo chat" para a pasta da principal | Não pedido; "Novo chat" continua na pasta raiz |
| Criar uma worktree nova para a principal | O usuário escolheu "Fazer checkout na pasta raiz" |
| Rastrear no reflog o checkout feito pelo botão | Assunto da spec `branch-safety`, ainda não aprovada |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Onde escolher | Item "Branch principal…" no menu de contexto do projeto, abre um diálogo | Usuário: "Menu do projeto → diálogo" | y |
| Campo do diálogo | Texto com autocomplete das branches locais (`refs/heads`), mais a opção "Automática" | Usuário: "Menu do projeto → diálogo", com o campo igual ao base da Nova demanda | y |
| Principal sem pasta aberta | O topo mostra uma linha da principal, apagada, com o botão "Fazer checkout na pasta raiz" | Usuário: "Linha da master + botão" | y |
| Projeto sem escolha | Detecção automática: `origin/HEAD`, senão `main`, senão `master` (a regra atual de `defaultBranchFrom`) | Usuário: "Detecção automática" | y |
| Limpeza automática | Usa a mesma branch principal efetiva (escolhida ou automática) | Usuário: "Sim, usar a escolhida" | y |
| Persistência | Coluna `principal_branch` (texto, null = automática) na tabela `projects`, por migração nova | Mesmo padrão de `color`, `pinned_at` e `emoji` | y |
| Ordem das linhas | Principal (ou a linha sem pasta) primeiro, depois a pasta raiz quando ela não é a principal, depois as demais na ordem atual | O pedido fixa só o topo; a raiz segue logo depois porque é onde "Novo chat" abre | y |
| Raiz em outra branch | Vira linha comum sem selo, e continua sem lixeira e sem "Remover worktree" | A pasta raiz não pode ser removida pelo git | y |
| Checkout com a raiz suja | Recusado com mensagem; nada muda | Mesma regra que a Nova demanda não isolada já aplica | y |
| Checkout com terminais abertos na raiz | Permitido; a confirmação avisa quantos terminais estão abertos nela | Os terminais continuam na mesma pasta; o usuário decide | y |
| Principal que não existe como branch local | A linha da principal mostra "Branch não encontrada" e não tem botão de checkout; a limpeza não remove nada | Sem `refs/heads/<principal>` não há o que abrir nem com o que comparar | y |
| Principal automática sem resultado | Sem selo e sem linha da principal; a raiz fica no topo como hoje | Nada a mostrar; o diálogo diz "Automática (nenhuma encontrada)" | y |

**Open questions:** none - all resolved or logged above.

Remaining implicit-requirement dimensions (auth, rate limits, idempotency, expiry, external dependencies) N/A for this scope: one local setting per project and one local `git checkout` started by a button.

---

## User Stories

### P1: Escolher a branch principal do projeto ⭐ MVP

**User Story**: Como usuário com vários repositórios, quero dizer qual branch é a principal de cada projeto, porque a detecção automática erra (Coinzz: `staging` no lugar de `master`).

**Why P1**: Sem a escolha, o resto não tem o que mostrar.

**Acceptance Criteria**:

1. PRB-01: The system SHALL mostrar o item "Branch principal…" no menu de contexto do projeto, logo depois de "Cor".
2. PRB-02: WHEN o usuário escolhe "Branch principal…" THEN the system SHALL abrir o diálogo "Branch principal de {projeto}" com um campo que sugere as branches locais do repositório e a opção "Automática ({detectada})", onde {detectada} é a branch que a detecção automática acha, ou "nenhuma encontrada".
3. PRB-03: WHEN o usuário digita o nome de uma branch local e usa "Salvar" THEN the system SHALL gravar essa branch como principal do projeto e fechar o diálogo.
4. PRB-04: WHEN o usuário marca "Automática" e usa "Salvar" THEN the system SHALL apagar a escolha do projeto, voltando à detecção automática.
5. PRB-05: IF o nome digitado não é uma branch local do repositório THEN the system SHALL mostrar "Branch local não encontrada: {nome}" no diálogo e não gravar nada.
6. PRB-06: The system SHALL usar como branch principal efetiva a branch escolhida para o projeto, e sem escolha a primeira entre o alvo de `origin/HEAD`, `main` e `master` que a detecção encontrar.
7. PRB-07: WHEN o app reinicia THEN the system SHALL manter a branch principal escolhida de cada projeto.
8. PRB-08: WHEN o diálogo abre num projeto com escolha gravada THEN the system SHALL mostrar o campo preenchido com a branch escolhida; sem escolha, a opção "Automática" SHALL vir marcada.

**Independent Test**: No Coinzz, escolher `master` pelo menu, reiniciar o app, reabrir o diálogo: campo com `master`.

---

### P1: Principal no topo da lista do projeto ⭐ MVP

**User Story**: Como usuário, quero ver a branch principal sempre no topo do projeto, para não confundir a branch em que a pasta raiz está com a principal.

**Why P1**: É o defeito relatado.

**Acceptance Criteria**:

1. PRB-10: WHEN uma worktree do projeto está na branch principal efetiva THEN the system SHALL mostrar essa worktree como a primeira linha do projeto, com o selo "principal" no mesmo visual de `captures/sidebar-coinzz.png`.
2. PRB-11: The system SHALL mostrar o selo "principal" só na linha da branch principal efetiva; a pasta raiz em outra branch SHALL aparecer sem selo.
3. PRB-12: The system SHALL ordenar as linhas do projeto assim: a da branch principal (worktree ou linha sem pasta), depois a pasta raiz quando ela não é a da principal, depois as demais worktrees na ordem do `git worktree list`.
4. PRB-13: The system SHALL manter a pasta raiz sem o botão de lixeira e sem o item "Remover worktree" ativo, esteja ela na principal ou não.
5. PRB-14: WHILE nenhuma worktree está na branch principal efetiva e ela existe como branch local the system SHALL mostrar como primeira linha do projeto uma linha apagada com o nome da branch, o selo "principal", o texto "Sem pasta aberta" e o botão "Fazer checkout na pasta raiz".
6. PRB-15: WHILE a branch principal efetiva não existe como branch local the system SHALL mostrar como primeira linha do projeto uma linha apagada com o nome da branch, o selo "principal" e o texto "Branch não encontrada", sem botão.
7. PRB-16: WHILE o projeto não tem branch principal efetiva (sem escolha e a detecção não acha nenhuma) the system SHALL mostrar as linhas sem selo e sem linha da principal, com a pasta raiz primeiro.
8. PRB-17: WHEN o usuário salva uma nova branch principal no diálogo THEN the system SHALL atualizar a ordem e o selo das linhas do projeto sem reiniciar o app.

**Independent Test**: No Coinzz com `master` escolhida: primeira linha "master · principal · Sem pasta aberta"; segunda, `fix/security-bola-public-links` sem selo.

---

### P1: Abrir a principal na pasta raiz ⭐ MVP

**User Story**: Como usuário, quero trazer a principal para a pasta raiz com um clique quando ela não está aberta em nenhuma pasta.

**Why P1**: É a ação da linha sem pasta que o usuário escolheu.

**Acceptance Criteria**:

1. PRB-20: WHEN o usuário usa "Fazer checkout na pasta raiz" THEN the system SHALL pedir confirmação com o texto "Trocar a pasta raiz de {atual} para {principal}?", onde {atual} é a branch da raiz ou "HEAD destacado".
2. PRB-21: WHILE há terminais abertos na pasta raiz, WHEN a confirmação de PRB-20 aparece the system SHALL incluir nela "{n} terminal(is) aberto(s) na pasta raiz vão continuar nela, já na {principal}."
3. PRB-22: WHEN o usuário confirma THEN the system SHALL rodar `git checkout {principal}` na pasta raiz e mostrar a raiz como primeira linha do projeto com o selo "principal".
4. PRB-23: IF a pasta raiz tem arquivos alterados sem commit THEN the system SHALL recusar com "A pasta raiz tem {n} arquivo(s) alterados sem commit. Faça commit/stash antes." e não trocar de branch.
5. PRB-24: IF o `git checkout` falha THEN the system SHALL mostrar a mensagem de erro do git e manter a lista como estava.
6. PRB-25: WHEN o usuário cancela a confirmação THEN the system SHALL não rodar nenhum comando git.

**Independent Test**: Num repositório de teste com a raiz limpa em `feat/x` e `master` sem pasta: usar o botão, confirmar; `git -C raiz branch --show-current` imprime `master`.

---

### P1: Limpeza usa a mesma principal ⭐ MVP

**User Story**: Como usuário, quero que a limpeza automática só remova worktrees cuja branch entrou na principal que escolhi.

**Why P1**: Com a detecção automática, o Coinzz mediria contra `staging`, não contra `master`.

**Acceptance Criteria**:

1. PRB-30: WHEN a limpeza automática avalia um projeto THEN the system SHALL medir "já mesclada" contra a branch principal efetiva do projeto (PRB-06).
2. PRB-31: IF a branch principal efetiva não existe como branch local THEN the system SHALL não remover nenhuma worktree do projeto nessa rodada.
3. PRB-32: WHILE a worktree de uma branch é a da principal efetiva the system SHALL nunca removê-la pela limpeza.

**Independent Test**: Repositório de teste com `origin/HEAD` em `staging`, principal escolhida `master`, worktree `feat/y` mesclada em `master` mas não em `staging` e ociosa: a limpeza a remove.

---

## Edge Cases

- WHEN a principal escolhida é apagada do repositório depois THEN the system SHALL aplicar PRB-15 e PRB-31 até o usuário escolher outra.
- WHEN a principal está aberta numa worktree que não é a raiz THEN the system SHALL aplicar PRB-10 a essa worktree e pôr a raiz em segundo (PRB-12).
- WHEN o usuário escolhe a branch em que a raiz já está THEN the system SHALL mostrar a raiz como primeira linha com o selo, como hoje.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| PRB-01 | P1: Escolher a principal | Tasks | Pending |
| PRB-02 | P1: Escolher a principal | Tasks | Pending |
| PRB-03 | P1: Escolher a principal | Tasks | Pending |
| PRB-04 | P1: Escolher a principal | Tasks | Pending |
| PRB-05 | P1: Escolher a principal | Tasks | Pending |
| PRB-06 | P1: Escolher a principal | Tasks | Pending |
| PRB-07 | P1: Escolher a principal | Tasks | Pending |
| PRB-08 | P1: Escolher a principal | Tasks | Pending |
| PRB-10 | P1: Principal no topo | Tasks | Pending |
| PRB-11 | P1: Principal no topo | Tasks | Pending |
| PRB-12 | P1: Principal no topo | Tasks | Pending |
| PRB-13 | P1: Principal no topo | Tasks | Pending |
| PRB-14 | P1: Principal no topo | Tasks | Pending |
| PRB-15 | P1: Principal no topo | Tasks | Pending |
| PRB-16 | P1: Principal no topo | Tasks | Pending |
| PRB-17 | P1: Principal no topo | Tasks | Pending |
| PRB-20 | P1: Abrir na raiz | Tasks | Pending |
| PRB-21 | P1: Abrir na raiz | Tasks | Pending |
| PRB-22 | P1: Abrir na raiz | Tasks | Pending |
| PRB-23 | P1: Abrir na raiz | Tasks | Pending |
| PRB-24 | P1: Abrir na raiz | Tasks | Pending |
| PRB-25 | P1: Abrir na raiz | Tasks | Pending |
| PRB-30 | P1: Limpeza | Tasks | Pending |
| PRB-31 | P1: Limpeza | Tasks | Pending |
| PRB-32 | P1: Limpeza | Tasks | Pending |

**Coverage:** 25 total, 0 mapped to tasks, 25 unmapped ⚠️ (tasks come after approval)

---

## Sources

- ![sidebar-coinzz](captures/sidebar-coinzz.png) - non-binding - user: "essa branch aí, que está marcando como principal do projeto Coins, não é a principal. A principal é a master" - mostra o defeito; só o visual do selo "principal" é mantido (PRB-10)

---

## Success Criteria

- [ ] No Coinzz, com `master` escolhida, a primeira linha do projeto é `master` com o selo "principal".
- [ ] Nenhuma linha mostra "principal" numa branch que não é a principal efetiva.
