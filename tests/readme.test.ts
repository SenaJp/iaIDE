import { describe, expect, it } from 'vitest'
import { README_MAX, README_NAMES, readmeIntro } from '../src/shared/readme'

describe('readme intro', () => {
  it('drops the title matching the name and badge lines', () => {
    const md = [
      '[![CI](https://ci/badge.svg)](https://ci) ![npm](https://npm/v.svg)',
      '',
      '# IAide',
      '',
      '<img src="logo.png" alt="logo"> <a href="x"><img src="b.svg"></a>',
      'IDE para agentes. ![tela](docs/shot.png) Veja abaixo.',
      '',
      '## Uso',
      '```',
      '# IAide',
      '![not a badge](in-code.png)',
      '```'
    ].join('\n')
    expect(readmeIntro(md, 'iaide')).toBe(
      ['IDE para agentes. tela Veja abaixo.', '', '## Uso', '```', '# IAide', '![not a badge](in-code.png)', '```'].join('\n')
    )
  })

  it('keeps a title that is not the project name, and only the first title is checked', () => {
    expect(readmeIntro('# Outra coisa\n\nTexto', 'iaIDE')).toBe('# Outra coisa\n\nTexto')
    expect(readmeIntro('# Outra coisa\n\n# iaIDE\nTexto', 'iaIDE')).toBe('# Outra coisa\n\n# iaIDE\nTexto')
    expect(readmeIntro('#   iaIDE  #\nTexto', 'IAIDE')).toBe('Texto')
  })

  it('empty after cleanup gives null', () => {
    expect(readmeIntro('# iaIDE\n\n![b](x.svg)\n\n', 'iaIDE')).toBe(null)
    expect(readmeIntro('   \n', 'iaIDE')).toBe(null)
  })

  it('reads README names in order, up to 256 KB', () => {
    expect(README_NAMES).toEqual(['readme.md', 'readme.markdown', 'readme'])
    expect(README_MAX).toBe(256 * 1024)
  })
})
