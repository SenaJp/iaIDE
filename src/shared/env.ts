/** Only these names are listed, read or written: `.env`, `.env.local`, `.env.production.local`… */
export const ENV_FILE_RE = /^\.env(\.[A-Za-z0-9_-]+)*$/

export const ENV_KEY_RE = /^[A-Za-z_][A-Za-z0-9_.]*$/

/** Shown instead of a hidden value; fixed length so it never hints at the secret's size. */
export const ENV_MASK = '••••••••'

/**
 * One logical line of a .env file. `raw` is the original text (may span several lines for a multi-line quoted value)
 * and `eol` the line ending that followed it ('' on the last line); a var whose `raw` is null was edited and is
 * rewritten on save. Everything else is written back untouched.
 */
export type EnvLine =
  | { kind: 'var'; key: string; value: string; exported: boolean; trail: string; raw: string | null; eol: string }
  | { kind: 'other'; raw: string; eol: string }

export interface EnvDoc {
  lines: EnvLine[]
  /** Line ending for new lines: the file's first one. */
  eol: '\n' | '\r\n'
}

const ASSIGN = /^\s*(export\s+)?([A-Za-z_][A-Za-z0-9_.]*)\s*=(.*)$/

export function isEnvFileName(name: string): boolean {
  return ENV_FILE_RE.test(name)
}

export function isValidKey(key: string): boolean {
  return ENV_KEY_RE.test(key)
}

function dominantEol(text: string): '\n' | '\r\n' {
  return /\r?\n/.exec(text)?.[0] === '\r\n' ? '\r\n' : '\n'
}

export function parseEnv(text: string): EnvDoc {
  const parts = text.split(/(\r?\n)/)
  const rows = parts.filter((_, i) => i % 2 === 0)
  const eols = rows.map((_, i) => parts[2 * i + 1] ?? '')
  const lines: EnvLine[] = []
  for (let i = 0; i < rows.length; i++) {
    const m = ASSIGN.exec(rows[i])
    if (!m) {
      lines.push({ kind: 'other', raw: rows[i], eol: eols[i] })
      continue
    }
    const [, exp, key, rest] = m
    const lead = /^\s*/.exec(rest)![0]
    const q = rest[lead.length]
    if (q === '"' || q === "'") {
      // Quoted value: find the closing quote, possibly on a later line.
      let body = rest.slice(lead.length + 1)
      let end = closingQuote(body, q)
      let j = i
      while (end < 0 && j + 1 < rows.length) {
        j++
        body += '\n' + rows[j]
        end = closingQuote(body, q)
      }
      if (end < 0) {
        // Never closed: keep the line as-is rather than guess.
        lines.push({ kind: 'other', raw: rows[i], eol: eols[i] })
        continue
      }
      const inner = body.slice(0, end)
      let raw = rows[i]
      for (let k = i + 1; k <= j; k++) raw += eols[k - 1] + rows[k]
      lines.push({
        kind: 'var',
        key,
        value: q === '"' ? unescapeDouble(inner) : inner,
        exported: !!exp,
        trail: body.slice(end + 1),
        raw,
        eol: eols[j]
      })
      i = j
      continue
    }
    // A comment starts at a `#` preceded by whitespace, including the space right after `=`.
    const hash = rest.search(/\s#/)
    const value = (hash >= 0 ? rest.slice(0, hash) : rest).trim()
    const trail = value === '' ? rest : rest.slice(lead.length + value.length)
    lines.push({ kind: 'var', key, value, exported: !!exp, trail, raw: rows[i], eol: eols[i] })
  }
  return { lines, eol: dominantEol(text) }
}

function closingQuote(s: string, q: string): number {
  for (let i = 0; i < s.length; i++) {
    if (q === '"' && s[i] === '\\') i++
    else if (s[i] === q) return i
  }
  return -1
}

function unescapeDouble(s: string): string {
  return s.replace(/\\(.)/g, (_, c: string) => (c === 'n' ? '\n' : c === 'r' ? '\r' : c === 't' ? '\t' : c))
}

/** Value as written after `=`: bare when safe, otherwise quoted so dotenv reads it back unchanged. */
export function quoteValue(v: string): string {
  if (/^[^\s#"'\\`]*$/.test(v)) return v
  if (!v.includes("'") && !/[\r\n]/.test(v)) return `'${v}'`
  return `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\r/g, '\\r')}"`
}

export function serializeEnv(doc: EnvDoc): string {
  return doc.lines
    .map((l) => (l.kind === 'other' || l.raw !== null ? l.raw : `${l.exported ? 'export ' : ''}${l.key}=${quoteValue(l.value)}${l.trail}`) + l.eol)
    .join('')
}

/**
 * Put `original`'s line endings back on `text` from a textarea, which turns every CRLF into LF.
 * Line N gets the ending line N had; lines past the original's end get its first ending.
 */
export function restoreEol(text: string, original: string): string {
  const eols = original.match(/\r?\n/g) ?? []
  const dominant = dominantEol(original)
  const rows = text.split(/\r?\n/)
  return rows.map((r, i) => r + (i < rows.length - 1 ? (eols[i] ?? dominant) : '')).join('')
}

export function setVar(doc: EnvDoc, index: number, patch: { key?: string; value?: string }): EnvDoc {
  const lines = doc.lines.map((l, i) => (i === index && l.kind === 'var' ? { ...l, ...patch, raw: null } : l))
  return { ...doc, lines }
}

export function removeLine(doc: EnvDoc, index: number): EnvDoc {
  const lines = doc.lines.filter((_, i) => i !== index)
  // Removing the last line: the one before it becomes last and takes its (empty) ending.
  if (index === doc.lines.length - 1 && index > 0) lines[index - 1] = { ...lines[index - 1], eol: doc.lines[index].eol }
  return { ...doc, lines }
}

/** Append a variable before the file's trailing blank line, so the final newline stays put. */
export function addVar(doc: EnvDoc, key: string, value: string): EnvDoc {
  const lines = [...doc.lines]
  const last = lines[lines.length - 1]
  const at = addedIndex(doc)
  if (at < lines.length) {
    lines.splice(at, 0, { kind: 'var', key, value, exported: false, trail: '', raw: null, eol: doc.eol })
  } else {
    if (last) lines[lines.length - 1] = { ...last, eol: doc.eol }
    lines.push({ kind: 'var', key, value, exported: false, trail: '', raw: null, eol: last ? last.eol : '' })
  }
  return { ...doc, lines }
}

export function duplicateKeys(doc: EnvDoc): Set<string> {
  const seen = new Set<string>()
  const dup = new Set<string>()
  for (const l of doc.lines) {
    if (l.kind !== 'var') continue
    if (seen.has(l.key)) dup.add(l.key)
    seen.add(l.key)
  }
  return dup
}

/** Why the doc can't be saved from the table view, or null when it can. Duplicates only warn. */
export function envProblem(doc: EnvDoc): string | null {
  for (const l of doc.lines) if (l.kind === 'var' && !isValidKey(l.key)) return `Nome inválido: "${l.key || '(vazio)'}"`
  return null
}

/** `.env` first, then the rest alphabetically. */
export function sortEnvNames(names: string[]): string[] {
  return [...names].sort((a, b) => (a === '.env' ? -1 : b === '.env' ? 1 : a.localeCompare(b)))
}

/** Text shown in place of a hidden value. */
export function maskedLabel(value: string): string {
  return value === '' ? 'vazio' : ENV_MASK
}

/** Revealed line indexes after removing line `index`: it drops out and the lines below shift up. */
export function revealedAfterRemove(revealed: Set<number>, index: number): Set<number> {
  return new Set([...revealed].filter((i) => i !== index).map((i) => (i > index ? i - 1 : i)))
}

/** Index the line `addVar(doc, …)` lands at. */
export function addedIndex(doc: EnvDoc): number {
  const last = doc.lines[doc.lines.length - 1]
  return last && last.kind === 'other' && last.raw === '' ? doc.lines.length - 1 : doc.lines.length
}
