import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getCombinedPosProfile } from '../lib/pos-profile-api';
import { usePOSStore } from './pos-store';

vi.mock('../lib/pos-profile-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/pos-profile-api')>()),
  getCombinedPosProfile: vi.fn(),
  getCurrencyInfo: vi.fn().mockResolvedValue({ name: 'KZT', symbol: '₸' }),
}));

const profile = (printFormat: string) =>
  ({ name: 'POS-1', currency: 'KZT', print_format: printFormat }) as never;

describe('POS store profile loading', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    usePOSStore.setState({ posProfile: null, error: null });
    vi.mocked(getCombinedPosProfile).mockResolvedValue(profile('New'));
  });

  it('loads the profile without an error', async () => {
    await usePOSStore.getState().fetchPosProfile();

    expect(usePOSStore.getState()).toMatchObject({ error: null, currency: 'KZT', profileLoading: false });
    expect(usePOSStore.getState().posProfile?.name).toBe('POS-1');
  });

  it('replaces a cached profile with the current one', async () => {
    sessionStorage.setItem('posProfile', JSON.stringify(profile('Old')));

    await usePOSStore.getState().fetchPosProfile();

    expect(usePOSStore.getState().error).toBeNull();
    expect(usePOSStore.getState().posProfile?.print_format).toBe('New');
    expect(JSON.parse(sessionStorage.getItem('posProfile') || '{}').print_format).toBe('New');
  });
});
