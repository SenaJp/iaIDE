# Env Editor Specification

**Approved**: 2026-11-04 - user: "ja pode criar spec e commitar tudo. lembre-se de sempre criar as specs para documentarmos melhor o projeto" (written after the build: the plan with these decisions was approved in plan mode with "User has approved your plan.", and the user then asked for this spec and the commits)

## Problem Statement

Para mudar uma variável de ambiente de um projeto, o usuário sai do iaIDE e abre o `.env` em outro editor, e em worktrees isoladas o `.env` (geralmente fora do git) nem existe. O iaIDE ganha, dentro da tela do projeto, no canto direito, um editor dos arquivos `.env*` daquele worktree, com os valores mascarados.

## Goals

- [ ] Editar e salvar qualquer `.env*` da raiz do worktree aberto sem sair do app, sem perder comentários nem a formatação das linhas não tocadas.
- [ ] Nenhum valor aparece na tela sem um clique explícito do usuário.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Carregar o `.env` nos terminais abertos pelo app | Não pedido; terminais seguem herdando só o ambiente do app |
| `.env` em subpastas (monorepo) | Usuário escolheu "Todos .env* da raiz" |
| Editar comentários pela tabela | Comentários são preservados; edição deles fica no modo Texto |
| Manter edições não salvas ao trocar de worktree ou fechar o painel lateral | O painel desmonta; o usuário salva antes |
| Criptografar ou sincronizar valores entre worktrees | Não pedido |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Como mostrar valores (o painel MCPs nunca mostra env) | Mascarado com olho por linha | Usuário escolheu "Mascarado + olho (Recommended)" | y |
| Quais arquivos | Todos `.env*` da raiz do worktree, um por aba, `.env` primeiro | Usuário escolheu "Todos .env* da raiz (Recommended)" | y |
| Formato do editor | Tabela chave/valor com alternância para texto cru | Usuário escolheu "Ambos (toggle)" | y |
| Qual `.env` num worktree isolado | O da pasta do worktree aberto; oferece copiar do principal | Usuário escolheu "O do worktree aberto (Recommended)" | y |
| Onde fica o botão | Ícone de chave no header do worktree, ao lado do botão do painel lateral, abrindo a aba "Variáveis" do inspector | "no canto direito"; o inspector já é o painel direito | y |
| Nome de variável repetido | Destaca o campo, não bloqueia o salvar | Arquivos existentes podem ter repetições legítimas | n - agent default |
| `.env` que é symlink | Grava no alvo, mantendo o link | Worktrees costumam compartilhar um `.env` por link | n - agent default |
| Permissão de arquivo criado | 600 | Arquivo de segredos visível só para o dono | n - agent default |
| Tamanho máximo | 256 KB para ler e gravar | `.env` reais têm poucos KB; evita carregar arquivo errado gigante | n - agent default |
| Arquivo alterado fora do app | Recusa salvar e pede recarregar | Não sobrescrever edição feita em outro editor | n - agent default |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Abrir o editor no canto direito ⭐ MVP

**User Story**: Como usuário do iaIDE, quero um botão no canto direito da tela do projeto que abre os `.env*` daquele worktree.

**Why P1**: É o pedido.

**Acceptance Criteria**:

1. WHEN o usuário clica no ícone "Variáveis de ambiente" do header do worktree THEN o sistema SHALL mostrar o painel lateral com a aba "Variáveis" selecionada, abrindo o painel se estiver fechado.
2. The system SHALL listar como abas só os arquivos da raiz do worktree cujo nome é `.env` ou `.env.<segmento>` (segmentos de `A-Z a-z 0-9 _ -` separados por ponto), com `.env` primeiro e os demais em ordem alfabética.
3. IF um pedido aponta para uma pasta que não é a raiz de um worktree conhecido THEN o sistema SHALL recusar com "Pasta fora dos worktrees conhecidos".
4. IF um pedido usa um nome fora da regra do AC 2 THEN o sistema SHALL recusar com "Nome de arquivo inválido: use .env ou .env.<nome>".
5. WHEN o worktree não tem nenhum `.env*` THEN o sistema SHALL mostrar "Nenhum .env neste worktree" com o botão "Criar arquivo".

**Independent Test**: Abrir um projeto com `.env` e `.env.example`, clicar na chave e ver as abas `.env` e `.env.example`.

---

### P1: Valores mascarados ⭐ MVP

**User Story**: Como usuário, quero que os segredos fiquem escondidos até eu pedir, para poder abrir o painel com a tela compartilhada.

**Why P1**: Decisão do usuário; o app até aqui nunca mostrava valores de env.

**Acceptance Criteria**:

1. WHILE um valor está oculto o sistema SHALL mostrar `••••••••` (8 caracteres, qualquer que seja o tamanho do valor), ou "vazio" quando o valor é vazio.
2. WHEN o usuário clica no olho de uma linha THEN o sistema SHALL mostrar o valor dessa linha num campo editável, e WHEN clica de novo THEN SHALL ocultá-lo.
3. WHEN o usuário clica em "Mostrar todos" THEN o sistema SHALL revelar todas as linhas, e o mesmo controle, agora "Ocultar todos", SHALL ocultá-las.
4. WHEN o usuário adiciona uma variável THEN o sistema SHALL mostrá-la já revelada.
5. WHEN o usuário remove uma linha THEN as demais linhas SHALL manter o estado revelado/oculto que tinham.

**Independent Test**: Abrir o `.env`, ver só bolinhas, clicar no olho da primeira linha e ver o valor.

---

### P1: Editar e salvar pela tabela ⭐ MVP

**User Story**: Como usuário, quero editar nomes e valores, adicionar e remover variáveis e salvar sem estragar o resto do arquivo.

**Why P1**: É o pedido.

**Acceptance Criteria**:

1. The system SHALL ler os valores como o dotenv: prefixo `export`, aspas simples (literal) e duplas (com `\n`, `\"`, `\\`), comentário `#` depois de espaço fora de aspas, valor entre aspas duplas em várias linhas.
2. The system SHALL gravar um arquivo não editado byte a byte igual ao lido, com quebras LF ou CRLF.
3. WHEN o usuário salva depois de editar uma variável THEN o sistema SHALL reescrever só a linha dela, mantendo `export` e o comentário da linha, e as demais linhas iguais.
4. WHEN um valor tem espaço, `#`, aspas, barra invertida ou quebra de linha THEN o sistema SHALL gravá-lo entre aspas de forma que a leitura do AC 1 devolva o mesmo valor.
5. WHEN o usuário adiciona uma variável THEN o sistema SHALL gravá-la como última variável, antes da quebra de linha final do arquivo.
6. IF um nome não segue `^[A-Za-z_][A-Za-z0-9_.]*$` THEN o sistema SHALL desabilitar "Salvar" e mostrar `Nome inválido: "<nome>"` (ou `"(vazio)"`).
7. WHERE um nome aparece em mais de uma linha o sistema SHALL destacar o campo e SHALL permitir salvar.
8. IF o arquivo foi alterado no disco depois de lido THEN o sistema SHALL recusar o salvar com "<nome> foi alterado fora do app. Recarregue antes de salvar." e SHALL manter o conteúdo do disco.
9. WHEN o sistema salva THEN SHALL manter a permissão do arquivo e não deixar arquivo temporário na pasta.
10. WHERE o arquivo é um symlink o sistema SHALL gravar no alvo e manter o link.
11. IF o conteúdo passa de 256 KB THEN o sistema SHALL recusar ler ou gravar com "O arquivo passa de 256 KB".
12. IF uma aspa de valor não fecha até o fim do arquivo THEN o sistema SHALL manter a linha como está e não tratá-la como variável.
13. WHEN o usuário troca de arquivo com alterações não salvas THEN o sistema SHALL pedir confirmação "Descartar alterações?" antes de trocar.
14. WHEN o usuário troca de aba no inspector e volta para "Variáveis" THEN o sistema SHALL manter as alterações não salvas.

**Independent Test**: Editar `DATABASE_URL`, adicionar `NEW_VAR=hello world`, salvar e ver no disco o comentário intacto e `NEW_VAR='hello world'` no fim.

---

### P1: Modo Texto ⭐ MVP

**User Story**: Como usuário, quero ver e editar o arquivo inteiro como texto, para mexer em comentários ou colar um bloco.

**Why P1**: Usuário escolheu "Ambos (toggle)".

**Acceptance Criteria**:

1. WHEN o usuário escolhe "Texto" THEN o sistema SHALL mostrar o arquivo inteiro, comentários e valores incluídos, num campo editável.
2. WHEN o usuário volta para "Tabela" THEN a tabela SHALL refletir o que foi editado no texto.

**Independent Test**: Trocar para Texto e ver `# Banco` e os valores; trocar de volta e ver a tabela.

---

### P1: Criar arquivo ⭐ MVP

**User Story**: Como usuário, quero criar um `.env` quando o worktree não tem.

**Why P1**: Sem isso o estado vazio não leva a lugar nenhum.

**Acceptance Criteria**:

1. WHEN o usuário cria um arquivo pelo diálogo "Novo arquivo de ambiente" THEN o sistema SHALL criá-lo vazio na raiz do worktree com permissão 600 e abri-lo.
2. IF já existe um arquivo com esse nome THEN o sistema SHALL recusar com "<nome> já existe" sem alterar o arquivo.

**Independent Test**: Num worktree sem `.env`, clicar "Criar arquivo", confirmar `.env` e ver a aba `.env` vazia.

---

### P2: Copiar do worktree principal

**User Story**: Como usuário de worktree isolada, quero trazer o `.env` do principal com um clique.

**Why P2**: O `.env` costuma estar fora do git e não vem junto na worktree.

**Acceptance Criteria**:

1. WHERE o worktree aberto não é o principal o sistema SHALL oferecer "Copiar <nome> do principal" para cada `.env*` que o principal tem e o worktree não.
2. WHEN o usuário usa "Copiar <nome> do principal" THEN o sistema SHALL criar o arquivo no worktree com o mesmo conteúdo do principal.
3. IF o arquivo já existe no worktree THEN o sistema SHALL recusar com "<nome> já existe" e manter o conteúdo dele.
4. WHERE o worktree aberto é o principal o sistema SHALL não oferecer cópia.

**Independent Test**: Criar uma demanda isolada, abrir Variáveis, clicar "Copiar .env do principal" e ver o mesmo conteúdo.

---

### P2: Aviso de arquivo versionado

**User Story**: Como usuário, quero saber quando o arquivo que edito vai para o git.

**Why P2**: Evita commitar segredo por engano.

**Acceptance Criteria**:

1. WHERE o arquivo aberto é rastreado pelo git o sistema SHALL mostrar "<nome> é versionado no git: o que for salvo aqui vai para o repositório no próximo commit."

**Independent Test**: Abrir `.env.example` commitado e ver o aviso.

---

## Edge Cases

- IF a pasta do worktree não pode ser lida THEN o sistema SHALL listar nenhum arquivo.
- IF a consulta ao git falha THEN o sistema SHALL listar os arquivos como não versionados.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| ENV-01 | P1: Abrir o editor no canto direito | Tasks | Verified |
| ENV-02 | P1: Valores mascarados | Tasks | Verified |
| ENV-03 | P1: Editar e salvar pela tabela | Tasks | Verified |
| ENV-04 | P1: Modo Texto | Tasks | Verified |
| ENV-05 | P1: Criar arquivo | Tasks | Verified |
| ENV-06 | P2: Copiar do worktree principal | Tasks | Verified |
| ENV-07 | P2: Aviso de arquivo versionado | Tasks | Verified |

**Coverage:** 7 total, 7 mapped to tasks, 0 unmapped

---

## Sources

- Pedido de 2026-11-04: "quero que por dentro do iaIDE dentro do projeto tenha no canto direito a opção de editar as variaveis de ambiente do projeto".
- Respostas no plan mode: "Mascarado + olho (Recommended)", "Todos .env* da raiz (Recommended)", "Ambos (toggle)", "O do worktree aberto (Recommended)"; plano em `~/.claude/plans/quero-que-por-dentro-rustling-bee.md`.

---

## Success Criteria

- [ ] Editar um valor e salvar muda só aquela linha no disco.
- [ ] Abrir o painel nunca mostra um valor sem clique no olho, em "Mostrar todos" ou no modo Texto.
