# Git Init On Add Specification

**Approved**: 2026-11-26 - user: "se nao tiver o git repository cria de uma vez uai, manda direto na main"

## Problem Statement

Adicionar uma pasta que não é repositório git mostra `fatal: not a git repository (or any of the parent directories): .git` na barra lateral e o projeto não entra. O usuário quer que o app crie o repositório nessa hora e adicione o projeto.

## Goals

- [ ] Uma pasta comum vira projeto num passo só, já como repositório git.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Commit inicial no repositório novo | Pedido é criar o repositório; o primeiro commit fica com o usuário |
| Confirmação antes do `git init` | Usuário: "cria de uma vez" |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Comando | `git init` sem `-b`, seguindo o `init.defaultBranch` do usuário | Mesmo resultado que o usuário teria no terminal | y |
| Pasta pessoal e `/` | Recusadas com "Não vou criar um repositório git em {pasta}: escolha uma pasta de projeto." | Um repositório ali engoliria toda pasta abaixo dela | y |
| Outros erros do git (pasta que não existe, permissão) | Continuam aparecendo como hoje | Só "not a git repository" vira `git init` | y |

**Open questions:** none - all resolved or logged above.

Remaining implicit-requirement dimensions N/A for this scope: one local `git init` on a folder the user picked.

---

## User Stories

### P1: Adicionar pasta sem git ⭐ MVP

**User Story**: Como usuário, quero adicionar uma pasta que ainda não é repositório e já começar a usá-la no app.

**Why P1**: É o pedido.

**Acceptance Criteria**:

1. GIA-01: WHEN o usuário adiciona uma pasta que não está dentro de um repositório git THEN the system SHALL rodar `git init` nela e adicionar o projeto com essa pasta como repositório.
2. GIA-02: IF a pasta escolhida é a pasta pessoal do usuário ou a raiz do disco THEN the system SHALL recusar com "Não vou criar um repositório git em {pasta}: escolha uma pasta de projeto." sem criar repositório nem projeto.
3. GIA-03: IF o git falha por outro motivo (pasta inexistente) THEN the system SHALL mostrar o erro do git e não adicionar o projeto.

**Independent Test**: Adicionar uma pasta vazia: o projeto aparece e a pasta tem `.git`.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| GIA-01 | P1: Adicionar pasta sem git | Execute | Verified |
| GIA-02 | P1: Adicionar pasta sem git | Execute | Verified |
| GIA-03 | P1: Adicionar pasta sem git | Execute | Verified |

---

## Success Criteria

- [ ] Nenhum "fatal: not a git repository" ao adicionar uma pasta comum.

---

## Checks

**Mutations**: 3
**Build**: `npm run typecheck`; `npm run build`

**C1** - A plain folder becomes a repository and a project with that folder as `repoPath` (GIA-01, AC 1)
Proof: `npx vitest run tests/projects.test.ts -t "creates the repository and adds the project"`

**C2** - The home folder is refused with the message, no `.git`, no project (GIA-02, AC 2)
Proof: `npx vitest run tests/projects.test.ts -t "refuses to create a repository in the home folder"`

**C3** - `/` and the home folder with a trailing slash are refused; any other folder is allowed (GIA-02, AC 2)
Proof: `npx vitest run tests/projects.test.ts -t "refuses the filesystem root"`

**C4** - A missing folder fails with git's own "cannot change to … No such file or directory", is not created, and adds nothing (GIA-03, AC 3)
Proof: `npx vitest run tests/projects.test.ts -t "a missing folder still fails"`

**C5** - The home folder reached through a symlink is refused, no `.git`, no project (GIA-02, AC 2)
Proof: `npx vitest run tests/projects.test.ts -t "refuses the home folder through a symlink"`

**C6** - The home folder spelled in another letter case is refused on a case-insensitive disk (GIA-02, AC 2)
Proof: `npx vitest run tests/projects.test.ts -t "refuses the home folder spelled in another letter case"`
