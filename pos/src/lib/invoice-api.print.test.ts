import { beforeEach, describe, expect, it, vi } from 'vitest';
import { call } from '@ury/core';
import { networkPrint } from './invoice-api';

vi.mock('@ury/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@ury/core')>()),
  call: { get: vi.fn(), post: vi.fn() },
}));

describe('networkPrint', () => {
  beforeEach(() => vi.mocked(call.post).mockReset());

  it('resolves when the server accepted the job', async () => {
    vi.mocked(call.post).mockResolvedValue({ message: { status: 'Success' } } as never);
    await expect(networkPrint('INV-1', 'Bar', 'Standard')).resolves.toBeUndefined();
  });

  it('fails with the server reason when the printer is unreachable', async () => {
    vi.mocked(call.post).mockResolvedValue({
      message: { status: 'Failure', message: 'Failed to connect to printer' },
    } as never);
    await expect(networkPrint('INV-1', 'Bar', 'Standard')).rejects.toThrow('Failed to connect to printer');
  });
});
