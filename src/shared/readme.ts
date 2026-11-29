// What the project view shows of a README: kept pure so the cleanup is unit-tested.

/** README file names tried at the project root, in this order, matched without case. */
export const README_NAMES = ['readme.md', 'readme.markdown', 'readme']

/** Bytes read from a README at most. */
export const README_MAX = 256 * 1024

const LINKED_IMAGE = /\[!\[([^\]]*)\]\([^)]*\)\]\([^)]*\)/g
const IMAGE = /!\[([^\]]*)\]\([^)]*\)/g
const HTML_IMAGE = /<img\b[^>]*>/gi
const HTML_TAG = /<\/?[a-z][^>]*>/gi
const TITLE = /^#\s+(.*?)\s*#*\s*$/

/** A line made only of images (badges, logos), links around them and HTML wrappers. */
function badgeLine(line: string): boolean {
  if (!/!\[|<img\b/i.test(line)) return false
  return line.replace(LINKED_IMAGE, '').replace(IMAGE, '').replace(HTML_IMAGE, '').replace(HTML_TAG, '').trim() === ''
}

/**
 * The README without what the header already shows or cannot show: the first `# title` when it is the project's name,
 * lines made only of badges or images, and images elsewhere replaced by their alt text. Code blocks are left as they are.
 * Null when nothing is left.
 */
export function readmeIntro(md: string, name: string): string | null {
  const out: string[] = []
  let fence = false
  let titleSeen = false
  for (const line of md.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence
    if (fence || /^\s*(```|~~~)/.test(line)) {
      out.push(line)
      continue
    }
    const title = TITLE.exec(line)
    if (title && !titleSeen) {
      titleSeen = true
      if (title[1].toLowerCase() === name.trim().toLowerCase()) continue
    }
    if (badgeLine(line)) continue
    out.push(line.replace(LINKED_IMAGE, '$1').replace(IMAGE, '$1'))
  }
  const text = out.join('\n').replace(/^\s*\n/, '').trim()
  return text === '' ? null : text
}
