import { renderHook, waitFor, act } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { invalidateAvailabilityCache } from './availability-api';
import { useMenuAvailability } from './use-menu-availability';

const callGetMock = vi.fn();
const callPostMock = vi.fn();
let emitRealtime: (payload: { affected_items: string[] }) => void = () => {};

vi.mock('@ury/core', () => ({
  call: {
    get: (...args: any[]) => callGetMock(...args),
    post: (...args: any[]) => callPostMock(...args),
  },
}));

vi.mock('./realtime', () => ({
  useMenuAvailabilityChannel: (_branch: string, onEvent: typeof emitRealtime) => {
    emitRealtime = onEvent;
  },
}));

const availability = (item_code: string, available_qty = 5) => ({ item_code, sellable: true, available_qty });

const items = [{ item: 'A' }, { item: 'B' }, { item: 'C' }];

describe('useMenuAvailability', () => {
  beforeEach(() => {
    callGetMock.mockReset();
    callPostMock.mockReset();
    callPostMock.mockImplementation(async (_method: string, params: { item_codes: string }) => ({
      message: Object.fromEntries(
        (JSON.parse(params.item_codes) as string[]).map((code) => [code, availability(code)]),
      ),
    }));
    invalidateAvailabilityCache();
  });

  it('loads the menu in one request and refreshes only affected items per event', async () => {
    const { result } = renderHook(() => useMenuAvailability(items, 'Branch', 'Company'));
    await waitFor(() => expect(Object.keys(result.current.availabilityMap)).toEqual(['A', 'B', 'C']));
    expect(callPostMock).toHaveBeenCalledTimes(1);

    callGetMock.mockResolvedValueOnce({ message: availability('B', 0) });
    await act(async () => emitRealtime({ affected_items: ['B', 'NOT-ON-MENU'] }));

    await waitFor(() => expect(result.current.availabilityMap.B.available_qty).toBe(0));
    expect(callGetMock).toHaveBeenCalledTimes(1);
    expect(callPostMock).toHaveBeenCalledTimes(1);
  });
});
