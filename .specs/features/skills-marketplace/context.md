# Skills Marketplace Context

**Gathered:** 2026-11-04
**Spec:** `.specs/features/skills-marketplace/spec.md`
**Status:** Ready for design

---

## Feature Boundary

Marketplace de skills dentro do iaIDE (4 fontes), instalação em Global ou Projeto (repo principal), aba Skills por worktree com ver/remover, e atualização das skills instaladas pelo iaIDE.

---

## Implementation Decisions

### Fontes
- "Plugin marketplaces Claude (Recommended), Repos de skills avulsas (GitHub), skills.sh (registry Vercel), tech leads club (https://agent-skills.techleads.club/skills/)".

### Onde fica
- "View nova na sidebar (Recommended)".
- Projeto: "Aba 'Skills' própria (Recommended), Desinstalar/remover, Ver conteúdo do SKILL.md".

### Escopo
- Projeto: "Repo principal (Recommended)" - `<repoPath>/.claude/skills`, plugin `--scope project`.
- Agentes: "Só .claude/skills (Recommended)".

### Conflitos, atualizações, segurança
- Duplicada: "Badge + 'Reinstalar' c/ confirmação (Recommended)".
- Updates: "Incluir 'Atualizar'".
- Plugin com comando declarado: "Mostrar comando + confirmar (Recommended)".

### Agent's Discretion
Nenhum - defaults técnicos registrados como assumptions no spec.

### Declined / Undiscussed Gray Areas → Assumptions
Limites de tamanho, cache de 1 h, token via `gh auth token`, repo GitHub padrão `anthropics/skills` - no spec, Assumptions.

---

## Specific References

- https://agent-skills.techleads.club/skills/ (registry em `tech-leads-club/agent-skills`)
- https://skills.sh

---

## Deferred Ideas

None - discussion stayed within feature scope.
