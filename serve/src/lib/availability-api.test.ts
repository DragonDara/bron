import { beforeEach, describe, expect, it, vi } from 'vitest'

const callGet = vi.fn()
const callPost = vi.fn()

vi.mock('@ury/core', () => ({
  call: {
    get: (...args: unknown[]) => callGet(...args),
    post: (...args: unknown[]) => callPost(...args),
  },
}))

import {
  getAvailabilityMessage,
  getItemAvailability,
  invalidateAvailabilityCache,
} from './availability-api'

describe('availability-api', () => {
  beforeEach(() => {
    callGet.mockReset()
    callPost.mockReset()
    invalidateAvailabilityCache()
  })

  it('maps reason codes to messages', () => {
    expect(getAvailabilityMessage('PLAN_EXHAUSTED')).toBe('Sold out')
    expect(getAvailabilityMessage('UNKNOWN')).toBe('Currently unavailable')
  })

  it('caches display lookups', async () => {
    callGet.mockResolvedValue({
      message: {
        item_code: 'X',
        sellable: true,
        available_qty: 2,
        reason_code: 'AVAILABLE',
      },
    })
    const params = { item_code: 'X', branch: 'B', company: 'C' }
    await getItemAvailability(params)
    await getItemAvailability(params)
    expect(callGet).toHaveBeenCalledTimes(1)
  })

  it('loads a whole menu in one request, even when every card is mounted twice', async () => {
    callPost.mockResolvedValue({
      message: { X: { item_code: 'X', sellable: true }, Y: { item_code: 'Y', sellable: false } },
    })
    const codes = ['X', 'Y', 'X', 'Y']
    const results = await Promise.all(
      codes.map((item_code) => getItemAvailability({ item_code, branch: 'B', company: 'C' }))
    )

    expect(results.map((r) => r.item_code)).toEqual(codes)
    expect(callGet).not.toHaveBeenCalled()
    expect(callPost).toHaveBeenCalledTimes(1)
    expect(callPost.mock.calls[0][1]).toMatchObject({ item_codes: '["X","Y"]' })
  })
})
