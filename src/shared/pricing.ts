import type { ModelPrice, PricingTable } from './types'

// USD per million tokens, Anthropic first-party rates (cached 2026-10).
// Cache writes: 5-minute TTL = 1.25x input, 1-hour TTL = 2x input.
function price(input: number, output: number, cacheRead = input * 0.1): ModelPrice {
  return { input, output, cacheWrite5m: input * 1.25, cacheWrite1h: input * 2, cacheRead }
}

export const DEFAULT_PRICING: PricingTable = {
  'claude-fable-5-1': price(10, 50, 0.25),
  'claude-mythos-5-1': price(10, 50, 0.25),
  'claude-fable-5': price(10, 50),
  'claude-mythos-5': price(10, 50),
  'claude-opus-5-5': price(4, 20, 0.2),
  'claude-opus-5': price(5, 25),
  'claude-opus-4-8': price(5, 25),
  'claude-opus-4-7': price(5, 25),
  'claude-opus-4-6': price(5, 25),
  'claude-opus-4-5': price(5, 25),
  'claude-sonnet-5-5': price(2, 10, 0.2),
  'claude-sonnet-5': price(2, 10, 0.2),
  'claude-sonnet-4-6': price(3, 15),
  'claude-sonnet-4-5': price(3, 15),
  'claude-haiku-5-5': price(0.1, 0.5),
  'claude-haiku-4-5': price(1, 5)
}

/** Strip provider prefixes, date suffixes and context tags: `us.anthropic.claude-opus-4-5-20251101[1m]` -> `claude-opus-4-5`. */
export function normalizeModel(model: string): string {
  return model
    .replace(/\[.*?\]$/, '')
    .replace(/^.*?(claude-)/, '$1')
    .replace(/-v\d+(:\d+)?$/, '')
    .replace(/[-@]\d{8}$/, '')
}

export function priceFor(model: string, table: PricingTable): ModelPrice | null {
  const m = normalizeModel(model)
  if (table[m]) return table[m]
  // Longest prefix match (e.g. `claude-opus-5-5-fast` -> `claude-opus-5-5`).
  let best: string | null = null
  for (const key of Object.keys(table)) {
    if (m.startsWith(key) && (!best || key.length > best.length)) best = key
  }
  return best ? table[best] : null
}

export interface UsageTokens {
  input: number
  output: number
  cacheWrite5m: number
  cacheWrite1h: number
  cacheRead: number
}

export function costOf(model: string, u: UsageTokens, table: PricingTable): number {
  const p = priceFor(model, table)
  if (!p) return 0
  return (
    (u.input * p.input +
      u.output * p.output +
      u.cacheWrite5m * p.cacheWrite5m +
      u.cacheWrite1h * p.cacheWrite1h +
      u.cacheRead * p.cacheRead) /
    1_000_000
  )
}
