# Project Pin Specification

**Approved**: 2026-11-05 - user: "sim"

## Problem Statement

A lista de projetos da barra lateral é sempre alfabética. Com muitos repositórios, os projetos em que o usuário trabalha agora ficam misturados aos que ele abre raramente e exigem rolagem. Fixar um projeto o mantém no topo da lista até ser desafixado.

## Goals

- [ ] O usuário fixa e desafixa um projeto pelo menu de contexto ou por um botão no hover da linha.
- [ ] Projetos fixados aparecem antes dos demais, do último fixado para o primeiro, e continuam assim depois de reiniciar o app.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Seção "Fixados" separada na barra lateral | Usuário escolheu a mesma lista, fixados no topo |
| Ordenar projetos arrastando | Usuário escolheu "último fixado primeiro" |
| Fixar worktrees (demandas) | Não pedido; conversas já têm o próprio pin |
| Mudar a ordem de projetos fora da barra lateral (Marketplace, filtros de uso) | Pedido é sobre a lista da barra lateral |
| Atalho de teclado para fixar | Não pedido |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Onde o fixado aparece | Na mesma lista "Projetos", antes dos não fixados, com ícone de pin junto ao nome | Escolha do usuário: "Topo da lista" | y |
| Ordem entre fixados | Último fixado primeiro (`pinned_at` decrescente) | Escolha do usuário: "Último fixado primeiro" | y |
| Ordem dos não fixados | Alfabética sem diferenciar maiúsculas, como hoje | Mantém o comportamento atual | y |
| Onde fixar/desafixar | Item no menu de contexto do projeto e botão no hover da linha | Escolha do usuário: "Menu + ícone no hover" | y |
| Rótulos | "Fixar no topo" / "Desafixar", iguais aos das conversas | Código já usa esses rótulos em `chatMenu` | y |
| Persistência | Coluna `pinned_at` (epoch ms, null = não fixado) na tabela `projects`, por migração nova | Mesmo padrão de `color` e de `chat_meta.pinned_at` | y |
| Falha ao salvar | Atualização otimista; se o IPC falhar, recarrega a lista do disco | Mesmo padrão de `setProjectColor` | y |
| Remover e adicionar de novo | Projeto volta sem pin (é um registro novo) | Remover apaga a linha de `projects` | y |
| Acentos na ordem dos não fixados | Acento junto da letra (Ábaco perto de abc, Écho perto de e), com locale fixo `pt-BR` | Achado do Verifier; usuário escolheu "Acento junto da letra" em 2026-11-05 | y |
| Fixar recolhe/expande? | Não; pin e expansão são independentes | Nada na escolha do usuário liga os dois | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Fixar e desafixar projeto ⭐ MVP

**User Story**: Como usuário com muitos projetos, quero fixar os que uso agora para encontrá-los no topo da barra lateral sem rolar.

**Why P1**: É o pedido inteiro.

**Acceptance Criteria**:

1. PIN-01: WHEN o usuário clica com o botão direito num projeto não fixado THEN o menu SHALL mostrar "Fixar no topo"; WHEN o projeto está fixado THEN o mesmo item SHALL se chamar "Desafixar".
2. PIN-02: The system SHALL posicionar o item de fixar no menu do projeto logo depois do separador que segue "Cor" e antes de "Recolher"/"Expandir".
3. PIN-03: WHEN o usuário escolhe "Fixar no topo" no menu ou usa o botão "Fixar no topo" no hover da linha THEN o sistema SHALL gravar o projeto como fixado com o instante atual e a barra lateral SHALL mostrar o projeto antes de todos os não fixados.
4. PIN-04: WHEN o usuário escolhe "Desafixar" no menu ou usa o botão "Desafixar" no hover da linha THEN o sistema SHALL gravar o projeto como não fixado e a barra lateral SHALL devolvê-lo à sua posição alfabética entre os não fixados.
5. PIN-05: The system SHALL ordenar a lista de projetos da barra lateral com os fixados primeiro, do `pinnedAt` maior para o menor, e depois os não fixados por nome sem diferenciar maiúsculas.
6. PIN-06: WHILE um projeto está fixado a barra lateral SHALL mostrar um ícone de pin junto ao nome do projeto.
7. PIN-07: WHEN o app reinicia THEN `projects:list` SHALL devolver cada projeto com o `pinnedAt` gravado (null para os nunca fixados ou desafixados).
8. PIN-08: WHEN o banco existente (sem a coluna) é aberto pela versão nova THEN a migração SHALL adicionar `pinned_at` e todos os projetos existentes SHALL ter `pinnedAt` null.
9. PIN-09: IF gravar o pin falha THEN a barra lateral SHALL recarregar os projetos do disco, mostrando o estado persistido.

10. PIN-10: The system SHALL ordenar os não fixados ignorando acento além de maiúsculas, com locale `pt-BR` fixo, e nomes iguais exceto por acento ou maiúscula SHALL ter uma ordem única, qualquer que seja a ordem de entrada.

**Independent Test**: Com três projetos (a, b, c), fixar "c" e depois "b": a barra lateral mostra b, c, a. Reiniciar o app: mesma ordem. Desafixar "b": c, a, b.

---

## Edge Cases

- WHEN dois projetos não fixados diferem só em maiúsculas ("api" e "Billing") THEN a ordem SHALL ser alfabética ignorando maiúsculas (api, Billing). (PIN-05)
- WHEN todos os projetos estão fixados THEN a ordem SHALL ser só por `pinnedAt` decrescente. (PIN-05)
- WHEN nenhum projeto está fixado THEN a ordem SHALL ser a alfabética atual. (PIN-05)
- WHEN os não fixados são "zeta", "Ábaco", "beta", "Écho", "delta" THEN a ordem SHALL ser Ábaco, beta, delta, Écho, zeta. (PIN-10)
- IF `projects:setPinned` recebe um id inexistente THEN o sistema SHALL não alterar nenhum projeto. (PIN-03)

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| PIN-01 | P1: Fixar e desafixar projeto | Tasks | Pending |
| PIN-02 | P1: Fixar e desafixar projeto | Tasks | Pending |
| PIN-03 | P1: Fixar e desafixar projeto | Tasks | Pending |
| PIN-04 | P1: Fixar e desafixar projeto | Tasks | Pending |
| PIN-05 | P1: Fixar e desafixar projeto | Tasks | Pending |
| PIN-06 | P1: Fixar e desafixar projeto | Tasks | Pending |
| PIN-07 | P1: Fixar e desafixar projeto | Tasks | Pending |
| PIN-08 | P1: Fixar e desafixar projeto | Tasks | Pending |
| PIN-09 | P1: Fixar e desafixar projeto | Tasks | Pending |
| PIN-10 | P1: Fixar e desafixar projeto | Verification | Pending |

**Coverage:** 10 total, 10 mapped to checks

---

## Success Criteria

- [ ] Projeto fixado fica no topo da barra lateral depois de reiniciar o app.
- [ ] Fixar e desafixar custam um clique (hover) ou dois (menu).
