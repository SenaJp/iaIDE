# Criar demanda com worktree "prunable" no repositório

## Problema
Em um projeto com uma worktree registrada no git cuja pasta foi apagada por fora
(estado `prunable`, ex.: scratchpad de outra sessão do Claude), "Criar demanda"
isolada falhava com `ENOENT: no such file or directory, lstat '<pasta apagada>'`.
A worktree nova era criada, mas a busca final (`fs.realpathSync` em cada worktree
listada) quebrava na que não existe mais.

## Requisitos
- **CP-01** QUANDO o repositório tem uma worktree cuja pasta não existe, o sistema
  DEVE criar a demanda isolada e devolvê-la normalmente.
- **CP-02** O mesmo vale para o chat na branch principal (`mainBranchPath`).

## Solução
As duas buscas usam `sameFolder` (mesmo inode; texto quando a pasta não existe)
em vez de `realpathSync`.

## Checks
- C1 (CP-01): `tests/worktrees.test.ts` › "creates a worktree while another one
  has its folder deleted outside git" — falhava com o ENOENT antes do fix.
- C2 (CP-02): `mainBranchPath` roda `git worktree prune` antes de listar; a troca
  para `sameFolder` remove o mesmo ponto de falha.
