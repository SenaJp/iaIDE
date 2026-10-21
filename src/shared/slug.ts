/** Branch-safe slug for a demand title: `Correção do Login!` -> `correcao-do-login`. */
export function slugify(title: string): string {
  const s = title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9/._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-/.]+|[-/.]+$/g, '')
  return s.slice(0, 60) || `demanda-${Date.now()}`
}
