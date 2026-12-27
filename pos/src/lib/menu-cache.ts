import type { MenuItem } from './menu-api';
import type { MenuCourse } from './menu-course-api';

/**
 * Menus kept in localStorage for the length of a POS shift, one per
 * profile / room / order type / customer combination.
 *
 * A stored menu is used without asking the server again. It is downloaded anew
 * when a shift is opened, after signing out, or with "Clear cache" in the header.
 * Item availability changes with every order and must never be stored here.
 */

const STORAGE_KEY = 'ury_pos_menu';
/** Customers can each have their own entry, so the least recently saved are dropped. */
const MAX_MENUS = 10;

export interface CachedMenu {
  items: MenuItem[];
  courses: MenuCourse[];
}

interface StoredMenus {
  /** POS Opening Entry the menus belong to; null until the shift is known. */
  shift: string | null;
  menus: Record<string, CachedMenu>;
}

let stored: StoredMenus | null = null;

const read = (): StoredMenus => {
  if (stored) return stored;
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as StoredMenus | null;
    if (parsed?.shift && parsed.menus) stored = parsed;
  } catch {
    // Unreadable storage counts as empty.
  }
  stored ??= { shift: null, menus: {} };
  return stored;
};

const write = (next: StoredMenus) => {
  stored = next;
  // Without a shift there is nothing to tell a later page load that the menu is outdated.
  if (!next.shift) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage is full or blocked: the in-memory copy still serves this tab.
  }
};

export const getCachedMenu = (key: string): CachedMenu | null => read().menus[key] ?? null;

export const saveCachedMenu = (key: string, menu: CachedMenu) => {
  const { shift, menus } = read();
  const others = Object.entries(menus).filter(([other]) => other !== key);
  write({ shift, menus: Object.fromEntries([...others, [key, menu] as const].slice(-MAX_MENUS)) });
};

export const clearMenuCache = () => {
  stored = { shift: null, menus: {} };
  localStorage.removeItem(STORAGE_KEY);
};

/** Ties the stored menus to a shift. Returns true if they belonged to another one and were dropped. */
export const bindMenuCacheToShift = (shift: string): boolean => {
  const current = read();
  if (current.shift === shift) return false;

  const isAnotherShift = current.shift !== null;
  write({ shift, menus: isAnotherShift ? {} : current.menus });
  return isAnotherShift;
};
