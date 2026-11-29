# Remote Access Context

**Gathered:** 2026-11-29
**Spec:** `.specs/features/remote-access/spec.md`
**Status:** Ready for design

---

## Feature Boundary

Parear iPhone/iPad por QR e, pela rede local ou VPN, ver e controlar no Safari os chats do Claude Code que rodam no iaIDE do Mac, com HTTPS verificado pela CA do iaIDE.

---

## Implementation Decisions

### Alcance
- Mesma rede/VPN; sem relay. Usuário: "Mesma rede/VPN (Recomendado)".

### Confiança
- CA do iaIDE instalada uma vez por aparelho; tráfego HTTPS/WSS. Usuário: "Certificado instalado 1x (Recomendado)".

### Interface do aparelho
- Lista de chats; chat com abas Conversa e Terminal, caixa de prompt e teclas rápidas. Usuário: "Ambos com abas (Recomendado)".
- Terminal com visual próprio, responsivo, independente do Mac. Usuário: "ter um visual próprio baseado no aparelho, responsivo, independente do mac"; depois, entre texto refluído, Conversa como principal e PTY seguindo quem digita, escolheu "Texto refluído (Recomendado)".

### Pareamento
- Lembrado até revogar. Usuário: "Lembrado até revogar (Recomendado)".

### Escopo de controle
- Abas abertas no Mac, retomar chat e criar chat novo. Usuário: "Abertas + criar novo chat (Recomendado)".

### Servidor e QR
- Chave "Acesso remoto" em Preferências, desligada por padrão. Usuário: "Chave em Preferências (Recomendado)".
- QR num botão da barra lateral. Usuário: "Botão na barra lateral".

### Agent's Discretion
- Portas, seletor de endereço, nome do aparelho, filtro da Conversa, limite do prompt: defaults no Assumptions da spec, para o usuário corrigir na aprovação.

### Declined / Undiscussed Gray Areas → Assumptions
- None declined.

---

## Specific References

No specific requirements - open to standard approaches.

---

## Deferred Ideas

- Web app na tela inicial (PWA) e notificações push quando um chat espera permissão.
- Relay na nuvem para uso fora da rede sem VPN.
