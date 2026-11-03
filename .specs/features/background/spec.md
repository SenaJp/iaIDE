# Background Image Specification

**Approved**: 2026-11-03 - user: "User has approved your plan." (plan-mode approval of the combined plan, after choosing "Ambos" for image sources and "App todo, terminal incluso (Recomendado)" for coverage)

## Problem Statement

O iaIDE só tem fundos de cor sólida. O usuário quer personalizar o ambiente com uma imagem de fundo: fotos prontas de alta qualidade e também imagens próprias, sem perder a legibilidade do terminal.

## Goals

- [ ] Escolher um fundo entre presets embutidos, um arquivo do computador ou um link https.
- [ ] Ajustar escurecimento, desfoque e opacidade dos painéis para manter o texto legível.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Busca na API do Unsplash dentro do app | Exige chave de API; presets embutidos cobrem o pedido |
| Fundo diferente por projeto/worktree | Não pedido |
| Slideshow / troca automática | Não pedido |
| Vídeo ou GIF animado como fundo | GIF é aceito como arquivo, mas sem garantia de animação |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Origem dos presets | 8 fotos da CDN `images.unsplash.com` (Licença Unsplash, uso livre), embutidas em `resources/backgrounds/` | Usuário escolheu "Ambos"; embutir funciona offline | y |
| Crédito dos presets | Cada preset mostra "Unsplash" com link para a foto na CDN | Licença Unsplash não exige atribuição; nome do fotógrafo não foi verificável sem scraping | y |
| Como imagens remotas chegam à tela | O processo main baixa e guarda em `userData/backgrounds/`; o renderer só carrega `iaide-bg://` | CSP continua fechada (`img-src 'self' data: iaide-bg:`); funciona offline depois | y |
| Imagens próprias guardadas | Só a mais recente (arquivo ou link) fica em `userData/backgrounds/`; as anteriores são apagadas ao salvar uma nova | Evita acúmulo de arquivos grandes | y |
| Fundo padrão | Sem fundo (`kind: none`); escurecer 35%, desfoque 0 px, opacidade dos painéis 80% | Não muda o visual de quem não escolheu | y |
| Tamanho máximo de imagem própria | 15 MB, arquivo ou link | Fotos de alta resolução cabem; evita travar o app | y |
| Formatos aceitos | png, jpg/jpeg, webp, gif | Formatos de imagem do Chromium comuns | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Escolher um preset ⭐ MVP

**User Story**: Como usuário, quero escolher uma foto pronta como fundo do app inteiro.

**Why P1**: É o pedido central.

**Acceptance Criteria**:

1. The system SHALL oferecer 8 presets, cada um com título e crédito "Unsplash".
2. WHEN o usuário escolhe um preset em Preferências › Fundo THEN o sistema SHALL mostrar a imagem atrás de todo o app (barra lateral, área principal e terminal) e salvar a escolha nas preferências.
3. WHILE há um fundo ativo o sistema SHALL pintar o fundo da área principal, da barra lateral e do terminal com a cor do tema na opacidade `panelOpacity` (%), deixando a imagem visível por trás.
4. WHEN o app reabre com um fundo salvo THEN o sistema SHALL aplicar o fundo antes de as preferências chegarem do processo main.

**Independent Test**: Escolher "Via Láctea" e ver a foto atrás da barra lateral e do terminal; reabrir o app e ver o mesmo fundo.

---

### P1: Imagem própria ⭐ MVP

**User Story**: Como usuário, quero usar uma imagem do meu computador ou de um link.

**Why P1**: Usuário escolheu "Ambos".

**Acceptance Criteria**:

1. WHEN o usuário aciona "Escolher arquivo…" e seleciona um png/jpg/jpeg/webp/gif de até 15 MB THEN o sistema SHALL copiar o arquivo para `userData/backgrounds/` e aplicá-lo como fundo.
2. WHEN o usuário cola um link `https://` e aciona "Usar link" THEN o processo main SHALL baixar a imagem, guardá-la em `userData/backgrounds/` e aplicá-la como fundo.
3. IF o link não começa com `https://` THEN o sistema SHALL mostrar "Use um link https://" e manter o fundo atual.
4. IF a resposta do link tem status HTTP de erro THEN o sistema SHALL mostrar "Não foi possível baixar a imagem (HTTP <status>)" e manter o fundo atual.
5. IF o `content-type` da resposta não é `image/png`, `image/jpeg`, `image/webp` ou `image/gif` THEN o sistema SHALL mostrar "O link não aponta para uma imagem png, jpg, webp ou gif" e manter o fundo atual.
6. IF a imagem (arquivo ou link) passa de 15 MB THEN o sistema SHALL mostrar "A imagem passa de 15 MB" e manter o fundo atual.
7. IF o download não termina em 15 s THEN o sistema SHALL mostrar "O download demorou mais de 15 s" e manter o fundo atual.
8. WHEN uma nova imagem própria é salva THEN o sistema SHALL apagar as imagens próprias anteriores de `userData/backgrounds/`.

**Independent Test**: Colar um link https de foto e ver o fundo trocar; colar `http://` e ver o erro.

---

### P1: Ajustes de legibilidade ⭐ MVP

**User Story**: Como usuário, quero escurecer, desfocar e ajustar a opacidade dos painéis para ler o terminal confortavelmente.

**Why P1**: Usuário escolheu fundo inclusive no terminal; sem ajuste a leitura sofre.

**Acceptance Criteria**:

1. WHEN o usuário move "Escurecer" THEN o sistema SHALL cobrir a imagem com preto na opacidade escolhida (0–80%).
2. WHEN o usuário move "Desfoque" THEN o sistema SHALL desfocar a imagem no raio escolhido (0–20 px).
3. WHEN o usuário move "Opacidade dos painéis" THEN o sistema SHALL aplicar a opacidade escolhida (40–100%) às superfícies do critério P1-3.
4. IF um valor fora dos intervalos chega às preferências THEN o sistema SHALL limitá-lo ao intervalo (escurecer 0–80, desfoque 0–20, opacidade 40–100), arredondando para inteiro.
5. WHEN o usuário aciona "Remover fundo" THEN o sistema SHALL voltar às cores sólidas do tema, com terminal opaco.

**Independent Test**: Com um preset ativo, levar "Opacidade dos painéis" a 100% e ver o app igual ao sem fundo; levar a 40% e ver a foto através do terminal.

---

## Edge Cases

- IF o arquivo da imagem própria salva não existe mais THEN o sistema SHALL tratar o fundo como "sem fundo", sem mensagem de erro.
- IF o id de preset salvo não existe no catálogo THEN o sistema SHALL tratar o fundo como "sem fundo".
- IF o link https redireciona para um endereço que não é `https://` THEN o sistema SHALL mostrar "Use um link https://" e manter o fundo atual.
- IF o protocolo `iaide-bg://` recebe um nome com `..`, `/`, `\` ou extensão fora de png/jpg/jpeg/webp/gif, ou um host diferente de `preset`/`user` THEN o sistema SHALL responder 404 sem ler o disco.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| BG-01 | P1: Escolher um preset | Tasks | Verified |
| BG-02 | P1: Imagem própria | Tasks | Verified |
| BG-03 | P1: Ajustes de legibilidade | Tasks | Verified |

**Coverage:** 3 total, 3 mapped to tasks, 0 unmapped

---

## Sources

- Conversa de 2026-11-03: escolhas "Ambos" e "App todo, terminal incluso (Recomendado)"; plano aprovado em `~/.claude/plans/quero-que-tenha-a-eager-rain.md`.
- Licença Unsplash: https://unsplash.com/license

---

## Success Criteria

- [ ] Um preset, um arquivo local e um link https viram fundo em poucos cliques.
- [ ] Com os padrões (escurecer 35%, painéis 80%) o texto do terminal continua legível.
