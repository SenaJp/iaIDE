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

  it('html: tags go, text and alt texts stay, code keeps its brackets', () => {
    const md = [
      '<p align="center">',
      '  <img src="logo.png" alt="Logo">',
      '</p>',
      '<h1 align="center">Coinzz</h1>',
      '<!-- badges -->',
      'Veja <img src="x.png" alt="o fluxo"> abaixo, <b>rápido</b>.',
      'Pasta `~/wt/<repo>/<demanda>` e <a href="https://x.dev">site</a>.',
      '<div>',
      '',
      'Texto solto',
      '</div>'
    ].join('\n')
    expect(readmeIntro(md, 'coinzz')).toBe(
      ['Veja o fluxo abaixo, rápido.', 'Pasta `~/wt/<repo>/<demanda>` e site.', '', 'Texto solto'].join('\n')
    )
    // An HTML title that is not the name stays, as text.
    expect(readmeIntro('<h1 align="center">Outro</h1>\nTexto', 'coinzz')).toBe('Outro\nTexto')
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
