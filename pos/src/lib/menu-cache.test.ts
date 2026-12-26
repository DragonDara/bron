import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CachedMenu } from './menu-cache';

const menu = (item: string): CachedMenu => ({
  items: [{ item, item_name: item, item_image: null, rate: 1, course: 'Main' }],
  courses: [],
});

/** A fresh module has no in-memory copy, exactly like a page reload. */
const reload = async () => {
  vi.resetModules();
  return import('./menu-cache');
};

describe('menu cache', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('keeps the menu across reloads within a shift and drops it for the next one', async () => {
    const cache = await reload();
    cache.saveCachedMenu('hall', menu('Tea'));
    expect(cache.bindMenuCacheToShift('SHIFT-1')).toBe(false);

    const reloaded = await reload();
    expect(reloaded.getCachedMenu('hall')).toEqual(menu('Tea'));
    expect(reloaded.bindMenuCacheToShift('SHIFT-1')).toBe(false);
    expect(reloaded.bindMenuCacheToShift('SHIFT-2')).toBe(true);
    expect(reloaded.getCachedMenu('hall')).toBeNull();
  });

  it('does not carry a menu over a reload while its shift is unknown', async () => {
    (await reload()).saveCachedMenu('hall', menu('Tea'));

    expect((await reload()).getCachedMenu('hall')).toBeNull();
  });

  it('downloads again after the cache is cleared', async () => {
    const cache = await reload();
    cache.bindMenuCacheToShift('SHIFT-1');
    cache.saveCachedMenu('hall', menu('Tea'));
    cache.clearMenuCache();

    expect(cache.getCachedMenu('hall')).toBeNull();
    expect((await reload()).getCachedMenu('hall')).toBeNull();
  });

  it('keeps only the most recently saved menus', async () => {
    const cache = await reload();
    for (let i = 0; i < 10; i += 1) cache.saveCachedMenu(`customer-${i}`, menu(`v${i}`));
    cache.saveCachedMenu('customer-0', menu('v0-new'));
    cache.saveCachedMenu('customer-10', menu('v10'));

    expect(cache.getCachedMenu('customer-0')).toEqual(menu('v0-new'));
    expect(cache.getCachedMenu('customer-1')).toBeNull();
    expect(cache.getCachedMenu('customer-10')).toEqual(menu('v10'));
  });

  it('ignores unreadable storage and survives a full one', async () => {
    localStorage.setItem('ury_pos_menu', '{broken');
    const cache = await reload();
    expect(cache.getCachedMenu('hall')).toBeNull();

    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    cache.bindMenuCacheToShift('SHIFT-1');
    cache.saveCachedMenu('hall', menu('Tea'));
    expect(cache.getCachedMenu('hall')).toEqual(menu('Tea'));
  });
});
