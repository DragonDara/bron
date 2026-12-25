import { beforeEach, describe, expect, it, vi } from 'vitest'

const getRestaurantMenu = vi.fn()

vi.mock('@ury/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@ury/core')>()),
  call: { get: vi.fn(), post: vi.fn() },
  storage: { setItem: vi.fn(), getItem: vi.fn() },
  siteCurrencyCode: () => null,
}))
vi.mock('../lib/menu-api', () => ({
  getRestaurantMenu: (...args: unknown[]) => getRestaurantMenu(...args),
}))

import type { PosProfileCombined } from '../lib/pos-profile-api'
import { useServeStore } from './serve-store'

const row = (item: string) => ({ item, item_name: item, item_image: null, rate: 1, course: 'Main' })
const fetchMenu = () => useServeStore.getState().fetchMenuItems()

describe('serve-store fetchMenuItems', () => {
  beforeEach(() => {
    getRestaurantMenu.mockReset()
    useServeStore.setState({
      posProfile: { name: 'P' } as PosProfileCombined,
      selectedRoom: 'Hall',
      menuItems: [],
      error: null,
    })
  })

  it('shares one request between simultaneous identical calls, then loads again', async () => {
    getRestaurantMenu.mockResolvedValue([row('A')])
    await Promise.all([fetchMenu(), fetchMenu()])
    expect(getRestaurantMenu).toHaveBeenCalledTimes(1)
    expect(useServeStore.getState().menuLoading).toBe(false)

    await fetchMenu()
    expect(getRestaurantMenu).toHaveBeenCalledTimes(2)
  })

  it('ignores a slow response for a room that is no longer selected', async () => {
    let finishHall!: (rows: unknown[]) => void
    getRestaurantMenu.mockImplementation((_profile, room) =>
      room === 'Hall' ? new Promise((resolve) => (finishHall = resolve)) : Promise.resolve([row('TERRACE')])
    )
    const hall = fetchMenu()
    await Promise.resolve()
    useServeStore.setState({ selectedRoom: 'Terrace' })
    await fetchMenu()
    finishHall([row('HALL')])
    await hall

    expect(useServeStore.getState().menuItems.map((i) => i.item)).toEqual(['TERRACE'])
    expect(useServeStore.getState().menuLoading).toBe(false)
  })

  it('reports a failure and allows a retry', async () => {
    getRestaurantMenu.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([row('A')])
    await expect(fetchMenu()).rejects.toThrow('offline')
    expect(useServeStore.getState()).toMatchObject({ error: 'offline', menuLoading: false })

    await fetchMenu()
    expect(useServeStore.getState().menuItems).toHaveLength(1)
  })
})
