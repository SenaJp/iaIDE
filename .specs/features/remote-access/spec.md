# Remote Access Specification

**Approved**: 2026-11-29 - user: "Aprovado"

## Problem Statement

Os chats do Claude Code rodam no Mac, dentro do iaIDE. Longe da mesa, o usuário não vê se um chat está esperando permissão nem consegue responder. Ele usa iPhone e iPad e quer escanear um QR no iaIDE para abrir nesses aparelhos uma sessão privada e criptografada que mostra e controla os chats.

## Goals

- [ ] Escanear um QR no iaIDE pareia o iPhone/iPad; depois disso o Safari abre os chats sem escanear de novo, até o usuário revogar.
- [ ] Todo o tráfego entre aparelho e Mac passa por HTTPS verificado pela CA do iaIDE instalada no aparelho.
- [ ] No aparelho o usuário vê os chats abertos no Mac com status, lê a conversa, vê o terminal na largura do aparelho e digita prompts e teclas.
- [ ] Do aparelho o usuário retoma um chat recente e cria um chat novo num projeto.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Acesso fora da rede local sem VPN (relay na nuvem) | Usuário escolheu "Mesma rede/VPN" (2026-11-29) |
| App nativo iOS | Cliente é página web no Safari |
| Web app na tela inicial (PWA) | Storage separado do Safari: o cookie do pareamento não vale lá e o QR sempre abre no Safari |
| Notificações push no aparelho | Não pedido |
| Criar worktree pelo aparelho | Novo chat usa worktree existente |
| Manter o Mac acordado | Mac dormindo derruba a conexão; aparelho mostra "Desconectado" e tenta de novo |
| Gerar nova CA / trocar porta pela interface | CA é gerada uma vez; portas fixas |
| Redimensionar o PTY pelo aparelho | Usuário pediu visual "independente do mac" (2026-11-29) |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Alcance | Servidor escuta em todas as interfaces do Mac; funciona na mesma rede Wi-Fi e por VPN (ex.: Tailscale) | Usuário: "Mesma rede/VPN (Recomendado)" (2026-11-29) | y |
| Confiança e criptografia | iaIDE gera CA própria; aparelho instala o perfil 1x e confia nele; tráfego é HTTPS/WSS verificado | Usuário: "Certificado instalado 1x (Recomendado)" (2026-11-29). Safari iOS só expõe contexto seguro em HTTPS | y |
| Interface do aparelho | Lista de chats; chat com abas Conversa e Terminal, caixa de prompt e teclas rápidas | Usuário: "Ambos com abas (Recomendado)" (2026-11-29) | y |
| Duração do pareamento | Lembrado até revogar no modal "Aparelhos" | Usuário: "Lembrado até revogar (Recomendado)" (2026-11-29) | y |
| Escopo de controle | Abas abertas no Mac + retomar chat recente + criar chat novo | Usuário: "Abertas + criar novo chat (Recomendado)" (2026-11-29) | y |
| Quando escuta | Chave "Acesso remoto" em Preferências, desligada por padrão, lembrada após reiniciar | Usuário: "Chave em Preferências (Recomendado)" (2026-11-29) | y |
| Largura do terminal | Terminal do aparelho é o texto do buffer refluído na largura do aparelho; PTY nunca muda de tamanho pelo aparelho | Usuário: "ter um visual próprio baseado no aparelho, responsivo, independente do mac" e depois "Texto refluído (Recomendado)" (2026-11-29) | y |
| Onde fica o QR | Botão com ícone de celular na barra lateral abre o modal "Aparelhos" | Usuário: "Botão na barra lateral" (2026-11-29) | y |
| Portas | HTTPS 47100, HTTP de instalação 47101 | Porta fixa deixa o endereço do aparelho estável | n |
| Endereço no QR | Primeiro IPv4 da interface padrão; seletor no modal quando há mais de um | Mac com Wi-Fi + Tailscale tem dois endereços úteis | n |
| Mudança de IP | Verificada a cada 30 s enquanto ligado | DHCP troca o IP sem aviso | n |
| Nome do aparelho | "iPhone", "iPad" ou "Aparelho", pelo User-Agent | iPadOS Safari se anuncia como Mac: User-Agent "Macintosh" com toque vira "iPad" pelo cliente | n |
| Desligar o acesso | Fecha portas e conexões; aparelhos continuam pareados | Ligar de novo não exige escanear | n |
| Quantidade de aparelhos | Sem limite | Usuário controla pela lista e pelo Revogar | n |
| Conversa | Mostra mensagens do usuário, respostas do assistente (markdown) e cada ferramenta como uma linha; thinking e resultado de ferramenta não aparecem | Tela pequena; o Terminal mostra o resto | n |
| Prompt | Até 20000 caracteres, enviado como bracketed paste + Enter | Mesmo limite das tarefas agendadas; paste mantém quebras de linha sem enviar antes | n |
| Status "Nova resposta" | O aparelho mostra o status ao vivo do chat (Rodando, aguardando, Parado, Encerrado) sem "Nova resposta" | "Nova resposta" depende do que a tela do Mac já leu; o aparelho não compartilha essa leitura | n |
| Mac com IPv4 público direto na interface | O certificado cobre o endereço, mas a CA restrita (RA-49) não o valida; use a rede local ou a VPN | Restringir a CA vale mais que esse caso raro | n |
| Firewall do macOS | Pode pedir para aceitar conexões de entrada na primeira vez | App não assinado; comportamento do sistema | n |

**Open questions:** none - all resolved or logged above.

Implicit-requirement dimensions: validation (RA-35, RA-16), failure states (RA-04, RA-39..42), duplicate/retry (RA-14 uso único, RA-40 backoff), auth boundaries and rate limits (RA-15..24), concurrency (RA-38), data lifecycle (RA-14, RA-23, RA-07), state transitions (RA-01..03, RA-10..11), observability (RA-47), external dependency (RA-06 mudança de IP, RA-40 rede). Persistência: RA-02, RA-07, RA-24.

---

## User Stories

### P1: Ligar o acesso remoto ⭐ MVP

**User Story**: Como usuário, quero ligar e desligar o acesso remoto, para que o Mac só aceite aparelhos quando eu quiser.

**Why P1**: Sem servidor não há sessão remota; desligado por padrão protege quem não usa.

**Acceptance Criteria**:

1. WHILE "Acesso remoto" está desligado em Preferências the system SHALL não abrir nenhuma porta além do loopback do HookBridge. <!-- RA-01 -->
2. WHEN o usuário liga "Acesso remoto" THEN the system SHALL escutar HTTPS na porta 47100 e HTTP na porta 47101 em todas as interfaces e manter a chave ligada depois de reiniciar o app. <!-- RA-02 -->
3. WHEN o usuário desliga "Acesso remoto" THEN the system SHALL fechar as portas 47100 e 47101 e encerrar a conexão de todos os aparelhos em até 1 s. <!-- RA-03 -->
4. IF a porta 47100 ou 47101 está em uso ao ligar THEN the system SHALL deixar a chave desligada e mostrar em Preferências "Porta <n> em uso". <!-- RA-04 -->
5. The system SHALL servir HTTPS com certificado assinado pela CA "iaIDE Remote CA", RSA 2048, SHA-256, EKU serverAuth, validade de 397 dias, com SAN contendo cada IPv4 da máquina que não é loopback nem link-local e `<hostname>.local`. <!-- RA-05 -->
6. WHEN o conjunto de IPv4 da máquina muda enquanto o acesso está ligado THEN the system SHALL passar a servir um certificado novo da mesma CA cobrindo os endereços novos em até 30 s. <!-- RA-06 -->
7. The system SHALL gerar a CA uma única vez, com validade de 10 anos, e guardar a chave privada cifrada pelo `safeStorage` do Electron. <!-- RA-07 -->
8. The HTTP da porta 47101 SHALL responder apenas `/` (página de instalação) e `/ca.mobileconfig` (perfil da CA), e 404 para qualquer outro caminho. <!-- RA-08 -->

**Independent Test**: Ligar a chave; `curl --cacert <ca> https://<ip>:47100/` completa o TLS; desligar; a conexão é recusada.

---

### P1: Parear aparelho ⭐ MVP

**User Story**: Como usuário, quero escanear um QR no iaIDE para que meu iPhone/iPad passe a abrir os chats, e revogar quando quiser.

**Why P1**: É a porta de entrada e o limite de segurança.

**Acceptance Criteria**:

1. WHEN o usuário usa o botão "Aparelhos" (ícone de celular) na barra lateral THEN the system SHALL abrir o modal "Aparelhos". <!-- RA-09 -->
2. WHILE "Acesso remoto" está desligado the system SHALL mostrar no modal "Acesso remoto desligado" e o botão "Abrir Preferências", que abre Preferências. <!-- RA-10 -->
3. WHILE "Acesso remoto" está ligado the system SHALL mostrar no modal o QR "1. Instalar certificado" com `http://<ip>:47101/`, o QR "2. Parear" com `https://<ip>:47100/pair#t=<token>` e a impressão digital SHA-256 da CA. <!-- RA-11 -->
4. WHEN a máquina tem mais de um IPv4 servido THEN the system SHALL mostrar no modal um seletor de endereço, e os dois QRs SHALL usar o endereço escolhido. <!-- RA-12 -->
5. WHEN o aparelho abre `http://<ip>:47101/` THEN the system SHALL mostrar a impressão digital SHA-256 da CA, o botão "Baixar certificado" e os passos "Ajustes › Geral › VPN e Gerenciamento de Dispositivos › instalar iaIDE Remote CA" e "Ajustes › Geral › Sobre › Ajustes de Confiança de Certificados › ativar iaIDE Remote CA". <!-- RA-13 -->
6. The system SHALL usar como token de pareamento 32 bytes aleatórios em base64url, de uso único, válidos por 5 min, e SHALL trocar o QR "2. Parear" por um token novo quando o atual expira com o modal aberto. <!-- RA-14 -->
7. WHEN o aparelho abre o link de pareamento com token válido THEN the system SHALL registrar o aparelho com o nome tirado do User-Agent, definir o cookie `iaide_device` com `HttpOnly; Secure; SameSite=Strict; Max-Age=34560000` e mostrar a lista de chats. <!-- RA-15 -->
8. IF o token de pareamento é inválido, expirado ou já usado THEN the system SHALL responder 403 e o aparelho SHALL mostrar "QR expirado. Escaneie o QR de novo no iaIDE." <!-- RA-16 -->
9. IF um mesmo IP faz mais de 5 tentativas de pareamento inválidas em 60 s THEN the system SHALL responder 429 a esse IP até o fim da janela de 60 s. <!-- RA-17 -->
10. The system SHALL guardar do segredo do aparelho apenas seu hash SHA-256. <!-- RA-18 -->
11. IF uma requisição chega sem cookie `iaide_device` válido, fora de `/pair` e dos arquivos estáticos do cliente THEN the system SHALL responder 401, e um WebSocket nessa condição SHALL ser fechado com o código 4401. <!-- RA-19 -->
12. IF um WebSocket chega com `Origin` diferente da origem HTTPS do próprio servidor THEN the system SHALL fechá-lo com o código 4403. <!-- RA-20 -->
13. The system SHALL listar no modal cada aparelho pareado com nome, "Conectado agora" ou "Último acesso dd/mm HH:MM", e o botão "Revogar". <!-- RA-21 -->
14. WHEN o usuário usa "Revogar" THEN the system SHALL pedir confirmação "Revogar <nome>? Ele precisará escanear o QR de novo." <!-- RA-22 -->
15. WHEN o usuário confirma a revogação THEN the system SHALL remover o aparelho da lista, fechar as conexões dele e responder 401 ao cookie dele. <!-- RA-23 -->
16. WHEN um aparelho pareado abre `https://<ip>:47100/` THEN the system SHALL mostrar a lista de chats sem pedir pareamento. <!-- RA-24 -->

**Independent Test**: Abrir o modal, abrir o link do QR 2 no navegador com a CA confiada; a lista aparece; reabrir o mesmo link dá "QR expirado"; revogar no Mac derruba a página para "Aparelho não pareado".

---

### P1: Ver e controlar chats ⭐ MVP

**User Story**: Como usuário no iPhone/iPad, quero ver os chats do Mac, ler a conversa, ver o terminal e responder, para não precisar estar na mesa.

**Why P1**: É o motivo da feature.

**Acceptance Criteria**:

1. The system SHALL listar no aparelho as abas de chat abertas no Mac agrupadas pelo nome do projeto, cada uma com título e o mesmo texto de status que a barra lateral do Mac mostra. <!-- RA-25 -->
2. WHEN uma aba abre, fecha ou muda de status no Mac THEN the system SHALL refletir a mudança na lista do aparelho em até 2 s. <!-- RA-26 -->
3. WHILE não há aba de chat aberta no Mac the system SHALL mostrar na lista "Nenhum chat aberto no Mac." <!-- RA-27 -->
4. WHEN o usuário toca num chat da lista THEN the system SHALL abrir o chat na aba "Conversa", com as abas "Conversa" e "Terminal". <!-- RA-28 -->
5. The system SHALL mostrar na aba "Conversa" as mensagens do usuário, as respostas do assistente em markdown e cada uso de ferramenta como uma linha "<ferramenta>: <resumo>", sem thinking nem resultado de ferramenta. <!-- RA-29 -->
6. WHEN o transcript do chat aberto muda THEN the system SHALL mostrar os itens novos na aba "Conversa" em até 2 s e rolar até o fim se a vista já estava no fim. <!-- RA-30 -->
7. The system SHALL mostrar na aba "Terminal" até as últimas 5000 linhas do terminal do chat no Mac, com cores, juntando as linhas que o terminal quebrou e quebrando cada linha na largura do aparelho, sem rolagem horizontal. <!-- RA-31 -->
8. WHEN chega saída nova no terminal do chat aberto THEN the system SHALL atualizar a aba "Terminal" em até 300 ms e seguir o fim se a vista já estava no fim. <!-- RA-32 -->
9. The system SHALL nunca mudar colunas ou linhas do PTY a partir do aparelho. <!-- RA-33 -->
10. WHEN o usuário envia texto pela caixa de prompt THEN the system SHALL escrever no PTY `ESC[200~` + texto + `ESC[201~` seguido de `\r` e limpar a caixa. <!-- RA-34 -->
11. IF a caixa de prompt está vazia ou tem mais de 20000 caracteres THEN the system SHALL desabilitar "Enviar", e com mais de 20000 SHALL mostrar "Prompt muito longo". <!-- RA-35 -->
12. WHEN o usuário toca uma tecla rápida THEN the system SHALL escrever no PTY: Esc `\x1b`, Enter `\r`, ↑ `\x1b[A`, ↓ `\x1b[B`, Tab `\t`, Shift+Tab `\x1b[Z`, 1 `1`, 2 `2`, 3 `3`, Ctrl+C `\x03`. <!-- RA-36 -->
13. WHILE o chat aberto está aguardando o usuário the system SHALL mostrar acima das teclas rápidas uma faixa com o mesmo motivo de espera que o Mac mostra. <!-- RA-37 -->
14. The system SHALL entregar ao PTY as escritas do Mac e de cada aparelho na ordem em que chegam, sem bloquear nenhum deles. <!-- RA-38 -->
15. IF a aba do chat aberto no aparelho é fechada no Mac THEN the system SHALL mostrar "Chat encerrado no Mac" e voltar para a lista. <!-- RA-39 -->
16. IF a conexão com o Mac cai THEN the system SHALL mostrar a faixa "Desconectado — reconectando…" e tentar de novo após 1, 2, 4, 8, 16 e depois a cada 30 s. <!-- RA-40 -->
17. WHEN a conexão volta THEN the system SHALL esconder a faixa e recarregar a lista e o chat aberto. <!-- RA-41 -->
18. IF o Mac responde 401 ao aparelho THEN the system SHALL mostrar "Aparelho não pareado. Escaneie o QR em Aparelhos no iaIDE." e parar de reconectar. <!-- RA-42 -->
19. The system SHALL exibir o cliente do aparelho de 375 px a 1366 px de largura sem rolagem horizontal da página e respeitando as safe areas do iOS. <!-- RA-43 -->

**Independent Test**: Com um chat rodando no Mac, abrir no navegador em 390×844; ver status; mandar "oi" pela caixa; ver a resposta na Conversa e o terminal refluído; tocar Esc interrompe.

---

### P2: Retomar e criar chat pelo aparelho

**User Story**: Como usuário no aparelho, quero retomar um chat recente ou começar um novo num projeto.

**Why P2**: Amplia o controle; o MVP já cobre os chats abertos.

**Acceptance Criteria**:

1. WHEN o usuário usa "Retomar" THEN the system SHALL listar os 20 chats mais recentes, de todos os projetos, que não estão abertos no Mac, e tocar um SHALL abri-lo no Mac retomando a sessão e abri-lo no aparelho. <!-- RA-44 -->
2. WHEN o usuário usa "Novo chat", escolhe um projeto e uma worktree existente (a principal incluída) THEN the system SHALL abrir um chat novo nessa pasta no Mac e abri-lo no aparelho. <!-- RA-45 -->
3. WHEN um chat é aberto pelo aparelho THEN the system SHALL mostrá-lo como aba no Mac sem mudar a aba ativa do Mac. <!-- RA-46 -->

**Independent Test**: No aparelho, "Novo chat" › projeto › principal; a aba aparece no Mac sem foco e o chat abre no aparelho.

---

## Edge Cases

- IF a página de pareamento é aberta sem `#t=` THEN the system SHALL mostrar "QR expirado. Escaneie o QR de novo no iaIDE." (RA-16)
- IF o aparelho ainda não confia na CA THEN o Safari mostra o aviso de certificado do próprio iOS; a página de instalação explica os dois passos (RA-13).
- WHEN dois aparelhos abrem o mesmo chat THEN ambos recebem a mesma saída e as escritas de ambos chegam ao PTY (RA-38).
- WHEN o Mac reinicia o app com a chave ligada THEN aparelhos pareados reconectam sozinhos (RA-02, RA-24, RA-41).
- The system SHALL registrar no console do processo principal `[remote] <pair|connect|disconnect|revoke> <deviceId> <ip>` a cada pareamento, conexão, desconexão e revogação. <!-- RA-47 -->
- WHEN o app roda em `npm run dev` THEN the system SHALL servir em `/remote.html` a página do cliente do aparelho, e não a do desktop. <!-- RA-48 (added after the walk: the dev server answered every page with the desktop's index.html) -->
- The system SHALL criar a CA com a extensão crítica `nameConstraints` permitindo apenas IPv4 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, 100.64.0.0/10 e 127.0.0.0/8 e nomes `.local`, de modo que um certificado assinado por ela para outro endereço seja recusado. <!-- RA-49 (added after verification: the trusted root could vouch for any site) -->

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| RA-01 | P1: Ligar o acesso remoto | Tasks | Implementing |
| RA-02 | P1: Ligar o acesso remoto | Tasks | Implementing |
| RA-03 | P1: Ligar o acesso remoto | Tasks | Implementing |
| RA-04 | P1: Ligar o acesso remoto | Tasks | Implementing |
| RA-05 | P1: Ligar o acesso remoto | Tasks | Implementing |
| RA-06 | P1: Ligar o acesso remoto | Tasks | Implementing |
| RA-07 | P1: Ligar o acesso remoto | Tasks | Implementing |
| RA-08 | P1: Ligar o acesso remoto | Tasks | Implementing |
| RA-09 | P1: Parear aparelho | Tasks | Implementing |
| RA-10 | P1: Parear aparelho | Tasks | Implementing |
| RA-11 | P1: Parear aparelho | Tasks | Implementing |
| RA-12 | P1: Parear aparelho | Tasks | Implementing |
| RA-13 | P1: Parear aparelho | Tasks | Implementing |
| RA-14 | P1: Parear aparelho | Tasks | Implementing |
| RA-15 | P1: Parear aparelho | Tasks | Implementing |
| RA-16 | P1: Parear aparelho | Tasks | Implementing |
| RA-17 | P1: Parear aparelho | Tasks | Implementing |
| RA-18 | P1: Parear aparelho | Tasks | Implementing |
| RA-19 | P1: Parear aparelho | Tasks | Implementing |
| RA-20 | P1: Parear aparelho | Tasks | Implementing |
| RA-21 | P1: Parear aparelho | Tasks | Implementing |
| RA-22 | P1: Parear aparelho | Tasks | Implementing |
| RA-23 | P1: Parear aparelho | Tasks | Implementing |
| RA-24 | P1: Parear aparelho | Tasks | Implementing |
| RA-25 | P1: Ver e controlar chats | Tasks | Implementing |
| RA-26 | P1: Ver e controlar chats | Tasks | Implementing |
| RA-27 | P1: Ver e controlar chats | Tasks | Implementing |
| RA-28 | P1: Ver e controlar chats | Tasks | Implementing |
| RA-29 | P1: Ver e controlar chats | Tasks | Implementing |
| RA-30 | P1: Ver e controlar chats | Tasks | Implementing |
| RA-31 | P1: Ver e controlar chats | Tasks | Implementing |
| RA-32 | P1: Ver e controlar chats | Tasks | Implementing |
| RA-33 | P1: Ver e controlar chats | Tasks | Implementing |
| RA-34 | P1: Ver e controlar chats | Tasks | Implementing |
| RA-35 | P1: Ver e controlar chats | Tasks | Implementing |
| RA-36 | P1: Ver e controlar chats | Tasks | Implementing |
| RA-37 | P1: Ver e controlar chats | Tasks | Implementing |
| RA-38 | P1: Ver e controlar chats | Tasks | Implementing |
| RA-39 | P1: Ver e controlar chats | Tasks | Implementing |
| RA-40 | P1: Ver e controlar chats | Tasks | Implementing |
| RA-41 | P1: Ver e controlar chats | Tasks | Implementing |
| RA-42 | P1: Ver e controlar chats | Tasks | Implementing |
| RA-43 | P1: Ver e controlar chats | Tasks | Implementing |
| RA-44 | P2: Retomar e criar chat | Tasks | Implementing |
| RA-45 | P2: Retomar e criar chat | Tasks | Implementing |
| RA-46 | P2: Retomar e criar chat | Tasks | Implementing |
| RA-47 | Edge Cases | Tasks | Implementing |
| RA-48 | Edge Cases | Tasks | Implementing |
| RA-49 | Edge Cases | Tasks | Implementing |

**Coverage:** 49 total, 49 mapped to tasks

---

## Sources

- Pedido do usuário (2026-11-29): "preciso que seja possível eu escanear um qrcode no iaIde e abrir uma sessão privada criptografada em outros dispositivos, utilizo ipad e iphone e quero ser capaz de tocar as sessões desses dispositivos"
- Respostas do usuário às perguntas de alcance, confiança, interface, pareamento, escopo, servidor, largura, QR e terminal (2026-11-29) - registradas em Assumptions e em `context.md`
- Sem captures: telas descritas por resultado, layout é do construtor

---

## Success Criteria

- [ ] Do QR à lista de chats no iPhone em menos de 2 min na primeira vez (com instalação do perfil) e em menos de 5 s nas próximas.
- [ ] Nenhuma rota além de instalação, `/pair` e arquivos estáticos responde sem cookie de aparelho válido.
- [ ] Prompt enviado do aparelho aparece no terminal do Mac em menos de 1 s na mesma rede.
