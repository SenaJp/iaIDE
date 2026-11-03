import { describe, expect, it } from 'vitest'
import { parseLitellmPrices } from '../src/shared/pricing'

describe('parseLitellmPrices', () => {
  it('keeps first-party Claude models, converts to per-million and skips dated aliases', () => {
    const table = parseLitellmPrices({
      sample_spec: { input_cost_per_token: 1 },
      'claude-opus-5-5': {
        litellm_provider: 'anthropic',
        input_cost_per_token: 0.000004,
        output_cost_per_token: 0.00002,
        cache_creation_input_token_cost: 0.000005,
        cache_creation_input_token_cost_above_1hr: 0.000008,
        cache_read_input_token_cost: 2e-7
      },
      'claude-haiku-4-5-20251001': { litellm_provider: 'anthropic', input_cost_per_token: 0.000001, output_cost_per_token: 0.000005 },
      'anthropic.claude-opus-5-5': { litellm_provider: 'bedrock', input_cost_per_token: 0.000004, output_cost_per_token: 0.00002 },
      'claude-new-1': { litellm_provider: 'anthropic', input_cost_per_token: 0.000003, output_cost_per_token: 0.000015 }
    })
    expect(Object.keys(table).sort()).toEqual(['claude-new-1', 'claude-opus-5-5'])
    expect(table['claude-opus-5-5']).toEqual({ input: 4, output: 20, cacheWrite5m: 5, cacheWrite1h: 8, cacheRead: 0.2 })
    // Missing cache rates fall back to Anthropic's standard multipliers.
    expect(table['claude-new-1']).toEqual({ input: 3, output: 15, cacheWrite5m: 3.75, cacheWrite1h: 6, cacheRead: 0.3 })
  })
})
