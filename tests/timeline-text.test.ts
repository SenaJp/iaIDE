import { describe, expect, it } from 'vitest'
import { fullItemText, timelineFrom } from '../src/main/services/transcripts/parser'

const long = 'x'.repeat(5000)
const line = JSON.stringify({ type: 'assistant', uuid: 'u1', timestamp: '2026-11-03T10:00:00Z', message: { model: 'claude-opus-5-5', content: [{ type: 'text', text: 'oi' }, { type: 'text', text: long }] } })

describe('timeline full text', () => {
  it('copy text gets the full text of a long item', () => {
    const clipped = timelineFrom(JSON.parse(line), new Map())
    expect(clipped[1].text.length).toBeLessThan(5000)
    expect(fullItemText(`{"type":"user"}\n${line}\n`, 'u1:1')).toBe(long)
    expect(fullItemText(line, 'u1:0')).toBe('oi')
    expect(fullItemText(line, 'nope:0')).toBeNull()
  })
})
