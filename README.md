# iaIDE

Cockpit desktop para rodar o [Claude Code](https://claude.com/claude-code) em vários projetos ao mesmo tempo, uma demanda por **git worktree**, com visibilidade do que cada sessão está fazendo e custando.

- **Projetos e demandas**: adicione repositórios git; cada demanda vira uma worktree com branch própria (`~/Library/Application Support/IAide/worktrees/<repo>/<demanda>`, fora da pasta dos seus repositórios), sem conflito entre sessões paralelas.
- **Terminal real**: cada demanda abre o `claude` de verdade (PTY + xterm.js), com todas as features do CLI. Ao sair do Claude, o terminal continua como shell na worktree.
- **Status ao vivo**: hooks injetados só nas sessões abertas pelo app mostram quem está rodando, qual ferramenta está em uso e quem está **aguardando você** (com notificação nativa).
- **Tokens e custo**: por conversa, demanda, projeto, dia e modelo, com mix de cache lido/escrito, entrada e saída.
- **Subagents**: cada execução da ferramenta Agent, com tokens, custo, ferramentas usadas e a timeline completa do subagent.
- **Decisões**: planos aprovados/recusados (`ExitPlanMode`), perguntas respondidas (`AskUserQuestion`), commits e PRs, além de qualquer mensagem que você fixar.
- **MCPs e configuração**: servidores MCP efetivos por diretório (usuário, local, projeto, plugin), skills, hooks, permissões e plugins, com checagem de conexão via `claude mcp list`.

Tudo é local: o app só lê `~/.claude` e os seus repositórios. Nenhum dado sai da máquina.

## Requisitos

- macOS (Linux deve funcionar; Windows ainda não testado)
- [Claude Code](https://docs.claude.com/en/docs/claude-code) instalado e autenticado (`claude` no PATH do seu shell)
- git
- Para desenvolver: Node.js ≥ 22.12 (veja `.nvmrc`)

## Rodando

```bash
npm install
npm run dev        # app em modo desenvolvimento
npm test           # testes (parser, indexador, worktrees)
npm run dist       # gera o .dmg em dist/
```

Teste opcional contra os seus transcripts reais (compara o custo calculado com o custo reportado pelo CLI):

```bash
IAIDE_REAL=1 npx vitest run tests/real-data.test.ts
```

## Como funciona

```
src/
  main/                       processo principal (Node)
    services/transcripts/     parser + indexador incremental de ~/.claude/projects/**/*.jsonl
    services/git.ts           projetos e worktrees (git CLI)
    services/pty.ts           node-pty: `claude --session-id <uuid> --settings <hooks>`
    services/hookBridge.ts    servidor HTTP local (127.0.0.1, token aleatório) que recebe os hooks
    services/claudeConfig.ts  configuração efetiva: MCPs, skills, hooks, permissões
    services/queries.ts       consultas de sessões, uso, subagents e decisões
    db/                       SQLite embutido (node:sqlite), em ~/Library/Application Support/iaIDE
  preload/                    ponte IPC tipada
  renderer/                   React + Tailwind + Zustand + Recharts
  shared/                     tipos do IPC e tabela de preços
```

- **Indexação**: no início o app varre `~/.claude/projects` (inclusive conversas abertas fora do app) e depois acompanha os arquivos lendo só os bytes novos. Uso de tokens é deduplicado pelo id da mensagem. Subagents vêm de `<sessão>/subagents/agent-*.jsonl`.
- **Sessões abertas pelo app** recebem um UUID gerado pelo app (`--session-id`), então o app sabe exatamente qual transcript acompanhar. Os hooks entram via `--settings`, sem alterar nenhum arquivo de configuração seu.
- **Custo**: calculado por mensagem com a tabela em *Preços dos modelos* (editável; ao salvar, o histórico é recalculado). O valor tende a ficar ~5% abaixo do custo que o próprio CLI registra (`cost-state`), porque o CLI também conta chamadas auxiliares que não aparecem no transcript. Quando o valor do CLI existe, ele é exibido como principal.
- **Variáveis de ambiente**: se o app for aberto de dentro de uma sessão do Claude Code (ex.: `npm run dev` num terminal com `claude`), os marcadores dessa sessão são removidos do ambiente dos terminais; senão os Claudes filhos parariam de gravar transcript.

## Distribuição

O app não é distribuído pela Mac App Store: o sandbox obrigatório da loja impede executar o `claude` e ler `~/.claude`. O caminho é DMG assinado com Developer ID e notarizado:

1. Gere um certificado *Developer ID Application* e exporte como `.p12`.
2. Configure os secrets do repositório: `CSC_LINK` (p12 em base64), `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`.
3. Crie uma tag `vX.Y.Z`: o workflow `.github/workflows/ci.yml` testa, gera e anexa os `.dmg` (arm64 e x64) a um release em rascunho.

Sem os secrets, o build sai sem assinatura (o macOS pede "Abrir mesmo assim" na primeira execução).

## Desenvolvimento

Ganchos para automação/testes visuais:

- `IAIDE_USER_DATA=<dir>`: usa um perfil isolado (banco, projetos).
- `IAIDE_DRIVER=<arquivo.js>`: módulo CommonJS chamado com `{ win, app }` após a janela abrir; útil para scripts que navegam e tiram screenshots com `win.webContents.capturePage()`.
- `IAIDE_SWEEP_MS=<ms>`: encurta o intervalo da varredura de worktrees mergeadas (padrão 15 min); útil em walks.

## Licença

MIT
