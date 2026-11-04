# Skills Marketplace Specification

**Approved**: 2026-11-04 - user: "aprovo"

## Problem Statement

Hoje, para usar uma skill nova no Claude Code, o usuário sai do iaIDE, procura a skill em sites diferentes, e copia pastas ou roda `claude plugin install` no terminal, lembrando onde cada escopo grava. O pedido: "quero que tenha dentro do iaIDE acesso a marketplaces de SKILLS e que eu possa instalar essas skills direto pela IAIDE na minha máquina, escolhendo se quero instalar em um projeto específico ou na máquina globalmente, e também quando entrar em um projeto precisa listar as skills daquele projeto (veja se isso já existe)".

A listagem já existe em parte: `readClaudeConfig` (`src/main/services/claudeConfig.ts`) lê skills globais, do projeto e de plugins, e a aba "MCPs e config" do worktree mostra essa lista só para leitura. Não há marketplace, instalação, remoção, preview nem atualização.

## Goals

- [ ] Achar uma skill em qualquer das 4 fontes e instalá-la, global ou em um projeto, sem sair do iaIDE.
- [ ] Ao abrir um projeto, ver as skills que o Claude Code carrega ali, ler o SKILL.md e remover as que não quer.
- [ ] Saber quando uma skill instalada pelo iaIDE tem versão nova e atualizá-la em um clique.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Instalar em `.cursor/`, `.windsurf/`, `.agents/` ou outros agentes | Usuário escolheu "Só .claude/skills (Recommended)" |
| Commit automático da skill instalada no projeto | Grava os arquivos; o commit é do usuário |
| Publicar ou criar skills | Pedido é instalar |
| Instalar em worktree específico ou escopo `local` | Usuário escolheu "Repo principal (Recommended)" |
| Editar SKILL.md dentro do iaIDE | Pedido é ver; edição fica para o editor |
| Comandos (`.claude/commands`) e agentes (`.claude/agents`) avulsos | Pedido cita skills |
| Avaliação, comentários ou ranking próprio | Mostra o que a fonte publica (ex.: installs do skills.sh) |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Fontes | Plugin marketplaces do Claude Code, repos GitHub de skills avulsas, skills.sh, Tech Leads Club | Escolha do usuário | y |
| Onde fica o marketplace | View "Marketplace" na barra lateral | Escolha do usuário | y |
| Skills do projeto | Aba própria "Skills" no worktree, com ver SKILL.md e remover | Escolha do usuário | y |
| Escopo "Projeto" | Skill avulsa: `<repoPath>/.claude/skills/<nome>`; plugin: `claude plugin install --scope project` com cwd = `repoPath` | Escolha do usuário: "Repo principal (Recommended)" | y |
| Escopo "Global" | Skill avulsa: `<claudeHome>/skills/<nome>` (respeita `CLAUDE_CONFIG_DIR`); plugin: `--scope user` | Mesmo diretório que `readClaudeConfig` já lê | y |
| Skill já instalada | Badge "Instalada" + ação "Reinstalar" com confirmação; a pasta antiga vai para a Lixeira | Escolha do usuário | y |
| Agentes-alvo | Só `.claude/skills` | Escolha do usuário | y |
| Atualizações | Incluídas: skill instalada pelo iaIDE mostra "Atualização disponível" quando a versão remota muda | Escolha do usuário: "Incluir 'Atualizar'" | y |
| Plugin que declara comando de instalação | Modal mostra o comando exato; só roda após "Confirmar" | Escolha do usuário | y |
| Como detectar versão nova | Tech Leads: `contentHash` do registry; GitHub e skills.sh: SHA da árvore git da pasta da skill. Guardado em `.iaide-source.json` dentro da pasta instalada | Fontes publicam esses valores; não depende de entender o algoritmo do hash | y |
| Atualizar plugin | Ação "Atualizar" roda `claude plugin update <id> --scope <escopo>`; o CLI decide se há versão nova | O CLI já compara versões de plugin | y |
| Skill instalada sem `.iaide-source.json` | Sem verificação de atualização | Não sabemos a origem | y |
| Repos GitHub padrão | `anthropics/skills`; usuário adiciona/remove `owner/repo` | Repo oficial de skills da Anthropic | y |
| skills.sh sem busca | Mostra "Digite ao menos 2 caracteres para buscar" | API recusa busca com menos de 2 caracteres (`{"error":"Query must be at least 2 characters"}`) | y |
| Limites da skill baixada | Até 200 arquivos, 1 MB por arquivo, 5 MB no total | Skills reais têm poucos arquivos de texto; barra repo gigante por engano | y |
| Token GitHub | Usa `gh auth token` se disponível, senão anônimo (60 req/h) | `gh` já logado nesta máquina; sem configuração nova | y |
| Cache dos catálogos | 1 h no KV do app; botão "Recarregar" força | Mesmo padrão de `pricing:update`; evita rate limit | y |
| Lista em worktree que não é o principal | Aba Skills lê o diretório do worktree (o que o Claude carrega ali); install em "Projeto" grava no repo principal e avisa "aparece neste worktree depois do commit/merge" | É o que o Claude Code vê rodando no worktree | y |
| Lista de plugins | Tudo que `claude plugin list --available --json` retorna (314 do oficial + 3.604 do `anthropic-plugin-directory` em 2026-11-04), filtro por marketplace | Usuário: "Tudo que o CLI lista (Recommended)" (pergunta na aprovação das tasks) | y |
| Seção Skills de "MCPs e config" | Fica como está | Sem regressão; a aba nova é onde há ações | y |
| Skill de plugin na aba Skills | Mostra, sem "Remover"; dica "remova o plugin no Marketplace" | Pasta pertence ao plugin | y |
| Quando a skill passa a valer | Mensagem "Disponível nas próximas sessões do Claude" após instalar | Sessões abertas já carregaram a lista | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Instalar skill avulsa de Tech Leads, skills.sh ou GitHub ⭐ MVP

**User Story**: Como usuário do iaIDE, quero buscar uma skill num catálogo e instalá-la na máquina ou num projeto escolhido, sem terminal.

**Why P1**: É o pedido central.

**Acceptance Criteria**:

1. WHEN o usuário clica "Marketplace" na barra lateral THEN o sistema SHALL abrir a view Marketplace com as abas "Plugins Claude", "Tech Leads", "skills.sh" e "GitHub", nessa ordem.
2. WHEN a aba "Tech Leads" abre THEN o sistema SHALL listar as skills do `skills-registry.json` do repo `tech-leads-club/agent-skills` com nome, descrição e categoria.
3. WHEN o usuário digita um termo na busca de uma aba com catálogo carregado THEN o sistema SHALL mostrar só os itens cujo nome ou descrição contém o termo, sem diferenciar maiúsculas nem acentos.
4. WHEN o usuário escolhe uma categoria no filtro THEN o sistema SHALL mostrar só os itens dessa categoria.
5. WHEN o usuário digita 2 ou mais caracteres na aba "skills.sh" THEN o sistema SHALL buscar em `skills.sh/api/search` e listar nome, repo de origem e número de installs, ordenado por installs decrescente.
6. WHILE a busca da aba "skills.sh" tem menos de 2 caracteres o sistema SHALL mostrar "Digite ao menos 2 caracteres para buscar".
7. WHEN a aba "GitHub" abre THEN o sistema SHALL listar, por repo configurado, cada pasta que contém `SKILL.md`, com o nome da pasta e a descrição do frontmatter.
8. WHEN o usuário abre um item de skill THEN o sistema SHALL mostrar o conteúdo do SKILL.md remoto antes de instalar.
9. WHEN o usuário clica "Instalar" num item THEN o sistema SHALL perguntar o destino com as opções "Global" e "Projeto", e em "Projeto" uma lista dos projetos cadastrados.
10. WHILE um worktree está aberto o seletor de destino SHALL vir com "Projeto" e o projeto desse worktree pré-selecionados.
11. WHEN o usuário confirma "Global" THEN o sistema SHALL gravar a skill em `<claudeHome>/skills/<nome>/` com todos os arquivos da pasta remota.
12. WHEN o usuário confirma "Projeto" com um projeto THEN o sistema SHALL gravar a skill em `<repoPath>/.claude/skills/<nome>/` desse projeto.
13. WHEN a instalação termina THEN o sistema SHALL mostrar "Instalada" no item com o destino ("global" ou o nome do projeto) e a mensagem "Disponível nas próximas sessões do Claude".
14. The system SHALL gravar em `<pasta da skill>/.iaide-source.json` a fonte, a referência remota e a versão (hash) instalada.
15. WHILE uma instalação de um item está em andamento o botão "Instalar" desse item SHALL ficar desativado e mostrar "Instalando…".
16. The system SHALL marcar um item como "Instalada (global)" ou "Instalada (<projeto>)" quando existe pasta com o mesmo nome e `SKILL.md` no destino correspondente.

**Independent Test**: Abrir Marketplace → Tech Leads → instalar uma skill em "Projeto" de um repo de teste → a pasta aparece em `<repo>/.claude/skills/<nome>/` com SKILL.md e `.iaide-source.json`.

---

### P1: Ver e remover as skills de um projeto ⭐ MVP

**User Story**: Como usuário, ao entrar num projeto quero ver as skills que o Claude carrega ali, ler cada uma e remover as que não quero.

**Why P1**: Pedido explícito ("quando entrar em um projeto precisa listar as skills daquele projeto").

**Acceptance Criteria**:

1. WHEN o usuário abre a aba "Skills" de um worktree THEN o sistema SHALL listar as skills em três grupos, "Projeto", "Global" e "Plugins", nessa ordem, cada um com a contagem.
2. The system SHALL ordenar as skills de cada grupo por nome, alfabeticamente.
3. WHEN o usuário digita na busca da aba THEN o sistema SHALL mostrar só as skills cujo nome ou descrição contém o termo, e as contagens dos grupos SHALL refletir o filtro.
4. WHEN o usuário clica numa skill THEN o sistema SHALL mostrar o conteúdo do seu SKILL.md.
5. WHEN o usuário clica "Remover" numa skill de projeto ou global THEN o sistema SHALL pedir confirmação com o texto "Mover <nome> para a Lixeira?".
6. WHEN o usuário confirma a remoção THEN o sistema SHALL mover a pasta da skill para a Lixeira do sistema e tirá-la da lista.
7. The system SHALL NOT oferecer "Remover" para skills de plugin, e SHALL mostrar nelas "Parte do plugin <plugin>".
8. WHEN um grupo não tem skills THEN o sistema SHALL mostrar "Nenhuma skill" nesse grupo.
9. WHEN o usuário clica "Buscar no Marketplace" na aba THEN o sistema SHALL abrir a view Marketplace com o projeto desse worktree pré-selecionado como destino.
10. WHEN uma instalação ou remoção termina THEN as listas abertas da aba Skills SHALL se atualizar sem recarregar o app.
11. The system SHALL combinar `enabledPlugins` dos arquivos de settings (usuário, projeto, local) plugin a plugin, de modo que um arquivo posterior só sobrescreva as chaves que declara.  <!-- achado no walk: `enabledPlugins: {}` deixado por `claude plugin uninstall --scope project` escondia os plugins do usuário -->

**Independent Test**: Abrir um worktree com uma skill em `.claude/skills/` → aba Skills mostra em "Projeto" → ver SKILL.md → remover → pasta vai para a Lixeira.

---

### P2: Plugins dos marketplaces do Claude Code

**User Story**: Como usuário, quero navegar os plugins dos marketplaces que o Claude Code conhece e instalá-los, atualizá-los ou desinstalá-los no escopo que eu escolher.

**Why P2**: Plugins trazem skills, mas o mecanismo é o CLI do Claude; a instalação de skill avulsa já entrega o pedido.

**Acceptance Criteria**:

1. WHEN a aba "Plugins Claude" abre THEN o sistema SHALL listar os plugins que `claude plugin list --available --json` retorna (marketplace oficial, diretório Anthropic e os adicionados), com nome, descrição, nome do marketplace e número de installs quando houver.
2. WHEN o usuário confirma a instalação de um plugin em "Global" THEN o sistema SHALL rodar `claude plugin install <nome>@<marketplace> --scope user --json`.
3. WHEN o usuário confirma a instalação em "Projeto" THEN o sistema SHALL rodar `claude plugin install <nome>@<marketplace> --scope project --json` com diretório de trabalho no `repoPath` do projeto.
4. IF o CLI responde que o plugin declara um comando a executar THEN o sistema SHALL mostrar o comando exato num modal com "Confirmar" e "Cancelar", e só reexecutar a instalação com `--accept-command <sha256>` depois de "Confirmar".
5. WHEN o usuário cancela esse modal THEN o sistema SHALL não instalar nada e manter o item como não instalado.
6. The system SHALL marcar plugins já instalados com "Instalado (<escopo>)", a partir de `claude plugin list --json`.
7. WHEN o usuário clica "Atualizar" num plugin instalado THEN o sistema SHALL rodar `claude plugin update <id> --scope <escopo>` e mostrar a saída do CLI.
8. WHEN o usuário clica "Desinstalar" num plugin instalado e confirma THEN o sistema SHALL rodar `claude plugin uninstall <id> --scope <escopo>`.
9. WHEN o usuário adiciona um marketplace informando `owner/repo` ou URL THEN o sistema SHALL rodar `claude plugin marketplace add <fonte>` e recarregar a lista.
10. IF o CLI termina com erro THEN o sistema SHALL mostrar a mensagem de erro do CLI no item e não marcá-lo como instalado.

**Independent Test**: Com `CLAUDE_CONFIG_DIR` temporário, instalar um plugin do marketplace oficial em "Projeto" de um repo de teste → `<repo>/.claude/settings.json` passa a ter o plugin em `enabledPlugins`.

---

### P2: Atualizar skills instaladas pelo iaIDE

**User Story**: Como usuário, quero saber quando uma skill que instalei tem versão nova e atualizá-la.

**Why P2**: Escolha do usuário ("Incluir 'Atualizar'"); depende da instalação (P1).

**Acceptance Criteria**:

1. WHEN a aba Skills abre THEN o sistema SHALL comparar, para cada skill com `.iaide-source.json`, a versão gravada com a versão remota atual.
2. WHEN a versão remota difere da gravada THEN o sistema SHALL mostrar "Atualização disponível" e o botão "Atualizar" na skill.
3. WHEN o usuário clica "Atualizar" THEN o sistema SHALL baixar a versão remota, mover a pasta antiga para a Lixeira e gravar a nova com o `.iaide-source.json` atualizado.
4. IF a verificação remota falha THEN o sistema SHALL não mostrar o badge e SHALL manter a skill utilizável.
5. The system SHALL NOT verificar atualização de skills sem `.iaide-source.json`.

**Independent Test**: Instalar skill, editar a versão em `.iaide-source.json` para um valor antigo → reabrir aba Skills → aparece "Atualização disponível" → "Atualizar" restaura a versão atual.

---

### P2: Reinstalar skill já instalada

**User Story**: Como usuário, quero reinstalar uma skill que já tenho, por exemplo depois de editá-la sem querer.

**Acceptance Criteria**:

1. WHEN o usuário escolhe um destino onde a skill já está instalada THEN o sistema SHALL trocar "Instalar" por "Reinstalar" e pedir confirmação com o texto "Substituir <nome> em <destino>? A versão atual vai para a Lixeira.".
2. WHEN o usuário confirma THEN o sistema SHALL mover a pasta existente para a Lixeira e gravar a nova.
3. WHEN o usuário cancela THEN o sistema SHALL não alterar a pasta existente.

**Independent Test**: Instalar uma skill duas vezes no mesmo destino → segunda pede confirmação → pasta antiga aparece na Lixeira.

---

### P3: Gerenciar repos GitHub de skills

**User Story**: Como usuário, quero adicionar o repo GitHub de alguém com skills e ver as skills dele no Marketplace.

**Acceptance Criteria**:

1. WHEN o usuário adiciona `owner/repo` na aba GitHub THEN o sistema SHALL salvar o repo nas preferências e listar suas skills.
2. IF o texto não segue `owner/repo` (letras, números, `-`, `_`, `.`) THEN o sistema SHALL mostrar "Use o formato owner/repo" e não salvar.
3. IF o repo não existe ou não tem nenhuma pasta com `SKILL.md` THEN o sistema SHALL mostrar "Nenhuma skill encontrada em <owner/repo>".
4. WHEN o usuário remove um repo THEN o sistema SHALL tirá-lo das preferências e da lista, sem tocar skills já instaladas dele.

---

### P1: Edge Cases do Verifier

**User Story**: Como usuário, quero que o iaIDE só grave, troque e remova skills onde eu pedi, com o conteúdo que a fonte publica, mesmo quando o renderer, o disco ou a rede se comportam mal.

**Why P1**: Achados do Verifier (`verification.md`) sobre segurança e integridade da instalação.

**Acceptance Criteria**:

1. The system SHALL aceitar nos canais `skills:*` só um caminho igual ao `path` de um worktree registrado (o `path` é o id do worktree), SHALL recusar qualquer outro com "Worktree desconhecida" antes de ler ou gravar no disco, e SHALL derivar em main todo diretório a gravar ou remover a partir desse registro: `<worktree>/.claude/skills` ou `<claudeHome>/skills`.
2. WHEN o usuário cancela a confirmação "Substituir <nome> em <destino>? A versão atual vai para a Lixeira." THEN o sistema SHALL não baixar nenhum arquivo e a pasta existente SHALL ficar byte a byte igual.
3. WHEN o renderer pede a instalação de um item THEN o sistema SHALL instalar o item com o mesmo `id` do catálogo do próprio main, ignorando o `ref`, o nome e a fonte enviados pelo renderer.
4. IF a skill do Tech Leads não tem `contentHash` no registry (ausente ou vazio) THEN o sistema SHALL recusar a instalação com "Conteúdo não confere com o registry".
5. IF `.claude`, `.claude/skills`, `<claudeHome>/skills` ou a pasta da skill é um link simbólico, ou o caminho real do diretório de skills difere de `realpath(<repo ou worktree>)/.claude/skills` e de `realpath(<claudeHome>)/skills` THEN o sistema SHALL recusar instalar, reinstalar, atualizar e remover com "Link simbólico no caminho da skill", sem tocar nada fora do destino.
6. IF o `repo` gravado em `.iaide-source.json` não segue `owner/repo` THEN o sistema SHALL tratar a skill como sem `.iaide-source.json` e SHALL não fazer nenhuma chamada de rede para verificar sua versão.
7. IF os tamanhos que a árvore do GitHub informa passam de 200 arquivos, 1 MB num arquivo ou 5 MB no total THEN o sistema SHALL recusar com "Skill grande demais" antes de baixar qualquer arquivo.
8. WHILE baixa um arquivo da skill o sistema SHALL parar de ler a resposta assim que ela passa de 1 MB (ou recusá-la sem ler quando o `Content-Length` já passa) e SHALL recusar com "Skill grande demais".
9. IF a API do GitHub responde 403 sem `x-ratelimit-remaining: 0` e sem "rate limit" no corpo THEN o sistema SHALL mostrar "Não foi possível carregar <owner/repo>: HTTP 403" em vez da mensagem de limite.
10. WHEN `gh auth token` não devolve token THEN o sistema SHALL ler o token de novo na próxima carga do GitHub, e "Recarregar" SHALL ler o token de novo mesmo quando já havia um.

---

## Edge Cases

- IF uma fonte falha (rede, HTTP ≠ 200, JSON inválido) THEN o sistema SHALL mostrar "Não foi possível carregar <fonte>: <motivo>" com "Tentar de novo" naquela aba, e as outras abas SHALL seguir funcionando.
- IF a API do GitHub responde 403 ou 429 por limite THEN o sistema SHALL mostrar "Limite da API do GitHub atingido. Tente mais tarde ou rode `gh auth login`.".
- IF um download passa de 20 s THEN o sistema SHALL abortar a instalação e mostrar "Tempo esgotado ao baixar <arquivo>".
- IF a pasta remota não tem `SKILL.md` THEN o sistema SHALL recusar a instalação com "A pasta não contém SKILL.md".
- IF o nome da skill não segue `^[a-z0-9][a-z0-9._-]*$` (até 64 caracteres) THEN o sistema SHALL recusar com "Nome de skill inválido".
- IF algum caminho de arquivo da skill é absoluto ou contém `..` THEN o sistema SHALL recusar a instalação inteira com "Caminho inseguro na skill".
- IF a skill passa de 200 arquivos, 1 MB num arquivo ou 5 MB no total THEN o sistema SHALL recusar com "Skill grande demais".
- IF o hash baixado do Tech Leads não confere com o `contentHash` do registry THEN o sistema SHALL recusar com "Conteúdo não confere com o registry".
- IF a instalação falha em qualquer ponto THEN o destino SHALL ficar exatamente como estava antes (nada parcial; pasta antiga intacta).
- IF o projeto escolhido não existe mais no disco THEN o sistema SHALL recusar com "Projeto não encontrado".
- WHEN o catálogo está em cache com menos de 1 h THEN o sistema SHALL usá-lo sem acessar a rede, e "Recarregar" SHALL ignorar o cache.
- The system SHALL aceitar do renderer só id de projeto e nome de skill, nunca caminhos para gravar ou remover.
- The system SHALL só remover pastas que estão diretamente em um diretório `skills/` de projeto ou global e contêm `SKILL.md`.
- The system SHALL só passar ao shell ids de plugin e marketplace que seguem `^[A-Za-z0-9._@/:+-]+$`.
- IF o comando `claude` não existe no PATH do shell de login THEN o sistema SHALL mostrar "Claude Code CLI não encontrado" na aba Plugins Claude.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| SKM-01 | P1: Instalar skill avulsa - catálogos Tech Leads, skills.sh, GitHub (AC 1-8) | Tasks | Verified |
| SKM-02 | P1: Instalar skill avulsa - destino e gravação (AC 9-16) | Tasks | Verified |
| SKM-03 | P1: Ver e remover skills do projeto | Tasks | Verified |
| SKM-04 | P2: Plugins dos marketplaces do Claude Code | Tasks | Verified |
| SKM-05 | P2: Atualizar skills instaladas | Tasks | Verified |
| SKM-06 | P2: Reinstalar skill já instalada | Tasks | Verified |
| SKM-07 | P3: Gerenciar repos GitHub | Tasks | Verified |
| SKM-08 | Edge Cases: validação, segurança e falhas | Tasks | Verified |
| SKM-09 | P1: Edge Cases do Verifier | Execute | Done |

**Coverage:** 9 total, 0 mapped to tasks, 9 unmapped ⚠️ (tasks pending)

---

## Sources

- Pedido do usuário (Problem Statement) e respostas às perguntas no chat de 2026-11-04.
- `https://raw.githubusercontent.com/tech-leads-club/agent-skills/main/packages/skills-catalog/skills-registry.json` - formato `{version, categories, skills[{name, description, category, path, files[], contentHash}], deprecated}`, conferido em 2026-11-04.
- `https://skills.sh/api/search?q=<q>&limit=<n>` - `{skills[{id, source, skillId, name, installs}]}`; recusa q com menos de 2 caracteres. Conferido em 2026-11-04.
- `~/.claude/plugins/known_marketplaces.json` e `<installLocation>/.claude-plugin/marketplace.json` - catálogos de plugins do Claude Code.
- `claude plugin install --help` - `--scope user|project|local`, `--json`, `--accept-command <sha256>`; `claude plugin list --json` traz `id`, `scope`, `enabled`, `projectEnabled`.

---

## Success Criteria

- [ ] Instalar uma skill do Tech Leads num projeto leva menos de 5 cliques a partir da barra lateral.
- [ ] Nenhuma instalação falha deixa pasta parcial no destino.
- [ ] A aba Skills de um worktree mostra exatamente as skills que `readClaudeConfig` encontra para aquele diretório.
