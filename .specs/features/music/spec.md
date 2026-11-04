# Music Player Specification

**Approved**: 2026-11-04 - user: "User has approved your plan." (plan-mode approval of `~/.claude/plans/quero-a-possibilidade-de-shiny-cookie.md`, after choosing "Rádios online (Recomendado)", "Outras rádios/gêneros", "Rodapé da sidebar (Recomendado)" and "Não, independente (Recomendado)")

## Problem Statement

Quem passa horas no IAide ouve som de fundo para manter o foco, e hoje precisa de outro app ou de uma aba do navegador para isso. O pedido: "quero a possibilidade de ouvir músicas por dentro da aplicação, com opções de lofi, ruido marrom, ou música. o player deve ser somente de áudio".

## Goals

- [ ] Tocar lofi, ruído marrom ou outra rádio por gênero a partir da barra lateral, em um clique.
- [ ] Ruído marrom funcionar sem internet.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Vídeo, capa ou visualizador | Pedido: "o player deve ser somente de áudio" |
| Arquivos embutidos ou pasta local de músicas | Usuário escolheu "Rádios online (Recomendado)" |
| URL de rádio informada pelo usuário | Usuário escolheu "Outras rádios/gêneros" para "Música" |
| Integração com o Pomodoro | Usuário escolheu "Não, independente (Recomendado)" |
| Ruído branco e rosa | Pedido cita só ruído marrom |
| Nome da faixa tocando (metadados ICY) | Exige fetch do stream fora do `<audio>`; não pedido |
| Tocar sozinho ao abrir o app | Som inesperado ao abrir; não pedido |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Fonte de Lofi e Música | Rádios online por HTTPS, catálogo fixo no código | Escolha do usuário | y |
| O que é "Música" | Outras rádios por gênero (ambient, jazz, lounge, eletrônica, eclética) | Escolha do usuário | y |
| Onde fica o player | Widget no rodapé da barra lateral, logo abaixo do Pomodoro | Escolha do usuário | y |
| Relação com o Pomodoro | Nenhuma | Escolha do usuário | y |
| Ruído marrom | Gerado no app (Web Audio), sem rede | Não depende de servidor; funciona offline | y |
| Estações | Lofi: Box Lofi, laut.fm Lofi, SomaFM Fluid. Música: SomaFM Groove Salad, Drone Zone, Sonic Universe, Secret Agent, DEF CON; Radio Paradise Mellow e Eclectic | Cada URL respondeu 200 com `audio/*`, sem redirect, em 2026-11-04 | y |
| Estação padrão | Box Lofi, volume 50%, player visível | Lofi é a primeira opção do pedido | y |
| Ao abrir o app | Mostra a última estação e o volume salvos, parado | Ver Out of Scope | y |
| Pausar uma rádio | Desconecta o stream; Tocar reconecta ao vivo | Rádio ao vivo não tem "continuar de onde parou"; não gasta rede pausado | y |
| CSP | `media-src` com os hosts exatos das estações | Não abre `https:` inteiro | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Tocar uma estação pela barra lateral ⭐ MVP

**User Story**: Como usuário do IAide, quero escolher lofi, ruído marrom ou uma rádio de música no rodapé da barra lateral e ouvir sem sair do app.

**Why P1**: É o pedido.

**Acceptance Criteria**:

1. The system SHALL oferecer as categorias "Lofi", "Ruído" e "Música", nessa ordem, cada uma com pelo menos uma estação.
2. The system SHALL oferecer em "Ruído" a estação "Ruído marrom".
3. WHEN o usuário escolhe uma estação na lista do widget THEN o sistema SHALL tocá-la e marcá-la como a atual.
4. WHILE o áudio da estação está carregando o widget SHALL mostrar o nome da estação e "Carregando…".
5. WHILE a estação toca o widget SHALL mostrar o nome da estação e "Tocando".
6. WHEN o usuário aciona Pausar THEN o sistema SHALL parar o áudio e o widget SHALL mostrar "Pausado".
7. WHEN o usuário aciona Tocar com o player pausado ou parado THEN o sistema SHALL tocar a estação atual.
8. WHILE o player está parado (app recém-aberto) o widget SHALL mostrar o nome da estação e o nome da categoria dela.
9. WHILE a estação toca, WHEN o usuário troca de tela no app THEN o áudio SHALL continuar tocando.
10. The player SHALL tocar só áudio, sem vídeo, capa ou imagem da estação.

**Independent Test**: Abrir a lista no widget, escolher "Box Lofi", ouvir; pausar e tocar de novo; ir em Preferências e o som segue.

---

### P1: Ruído marrom offline ⭐ MVP

**User Story**: Como usuário, quero ruído marrom mesmo sem internet.

**Why P1**: Uma das três opções pedidas.

**Acceptance Criteria**:

1. WHEN o usuário escolhe "Ruído marrom" THEN o sistema SHALL gerar o som no app, sem baixar nada.
2. The gerador SHALL produzir só amostras finitas entre -1 e 1.
3. The gerador SHALL produzir ruído marrom: a média de |x[i] − x[i−1]| SHALL ser menor que 1/10 da mesma média no ruído branco de entrada.
4. The gerador SHALL começar e terminar o buffer com |amostra| ≤ 0,001, para o loop não estalar.

**Independent Test**: Desligar o Wi-Fi, escolher "Ruído marrom" e ouvir o som contínuo, sem estalo no loop.

---

### P1: Volume, preferência e visibilidade ⭐ MVP

**User Story**: Como usuário, quero ajustar o volume e reencontrar minha estação ao reabrir o app.

**Why P1**: Sem volume e memória o player incomoda a cada uso.

**Acceptance Criteria**:

1. The system SHALL usar por padrão: player visível, estação "Box Lofi", volume 0,5.
2. IF o volume salvo ou informado estiver fora de 0–1 ou não for número THEN o sistema SHALL limitá-lo a 0–1 (não número = 0,5).
3. IF a estação salva não existir no catálogo THEN o sistema SHALL usar "Box Lofi".
4. IF as preferências salvas não tiverem `music` THEN o sistema SHALL usar os padrões.
5. WHEN o usuário move o controle de volume THEN o sistema SHALL aplicar o novo volume ao som na hora e salvá-lo nas preferências.
6. WHEN o app reabre THEN o widget SHALL mostrar a última estação escolhida e o volume salvo, sem tocar.
7. WHERE "Mostrar o player na barra lateral" está desligado nas Preferências o widget SHALL ficar oculto e o áudio SHALL parar.

**Independent Test**: Escolher "Drone Zone", volume 20%, fechar e reabrir: widget mostra "Drone Zone", parado, volume 20%.

---

### P1: Falha de conexão ⭐ MVP

**User Story**: Como usuário, quero saber quando a rádio não carrega e poder tentar de novo.

**Why P1**: Rádio online depende da rede; sem aviso o player parece quebrado.

**Acceptance Criteria**:

1. IF o stream falha (rede ou formato) THEN o widget SHALL mostrar "Sem conexão" em vermelho.
2. WHEN o usuário aciona Tocar depois de "Sem conexão" THEN o sistema SHALL tentar a estação atual de novo ("Carregando…").
3. IF um evento de áudio (tocando, carregando, erro) chega com o player pausado ou parado THEN o sistema SHALL ignorá-lo.

**Independent Test**: Desligar o Wi-Fi, tocar "Groove Salad": "Sem conexão"; religar e tocar: "Tocando".

---

### P1: Mídia só de origens conhecidas ⭐ MVP

**User Story**: Como usuário, quero que o app só toque áudio dos servidores do catálogo.

**Why P1**: Abrir a CSP para qualquer host enfraquece a segurança do renderer.

**Acceptance Criteria**:

1. The CSP do renderer SHALL ter `media-src` com `'self'` e cada origem `https://` das estações do catálogo, e nada além.
2. The catálogo SHALL usar só URLs `https://`.

**Independent Test**: Tocar cada estação com o DevTools aberto: nenhuma violação de CSP no console.

---

### P1: Rádios tocam também no modo dev ⭐ MVP

**User Story**: Como desenvolvedor do IAide rodando `npm run dev`, quero que todas as rádios toquem como no app instalado.

**Why P1**: Em dev a página vem de `http://localhost:5173` e manda `Referer`; SomaFM responde 403 a qualquer `Referer` de outro site e as 6 rádios dela mostravam "Sem conexão" (achado do usuário em 2026-11-04: "algumas rádios estão sem conexão").

**Acceptance Criteria**:

1. The renderer SHALL enviar as requisições de áudio sem cabeçalho `Referer` (`<meta name="referrer" content="no-referrer">`).

**Independent Test**: Com o renderer servido por `http://localhost:5173`, tocar "Groove Salad": "Tocando".

---

## Edge Cases

- IF o usuário escolhe a estação que já toca THEN o sistema SHALL continuar tocando, sem reiniciar.
- WHEN o usuário troca de estação com outra tocando THEN o sistema SHALL parar a anterior antes de iniciar a nova.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| MUSIC-01 | P1: Tocar uma estação | Tasks | Verified |
| MUSIC-02 | P1: Ruído marrom offline | Tasks | Verified |
| MUSIC-03 | P1: Volume, preferência e visibilidade | Tasks | Verified |
| MUSIC-04 | P1: Falha de conexão | Tasks | Verified |
| MUSIC-05 | P1: Mídia só de origens conhecidas | Tasks | Verified |
| MUSIC-06 | P1: Rádios tocam também no modo dev | Tasks | Verified |

**Coverage:** 6 total, 6 mapped to tasks, 0 unmapped

---

## Sources

- Conversa de 2026-11-04: pedido do usuário e escolhas "Rádios online (Recomendado)", "Outras rádios/gêneros", "Rodapé da sidebar (Recomendado)", "Não, independente (Recomendado)"; plano aprovado em `~/.claude/plans/quero-a-possibilidade-de-shiny-cookie.md`.

---

## Success Criteria

- [ ] As três opções (lofi, ruído marrom, música) tocam a partir do widget.
- [ ] Ruído marrom toca com o Wi-Fi desligado.
