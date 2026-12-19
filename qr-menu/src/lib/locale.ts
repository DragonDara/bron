import {
  isMenuLocale,
  resolveMenuLocale,
  type MenuLocale,
} from '@ury/menu-blocks'

const LOCALE_STORAGE_KEY = 'ury.qrMenu.locale'

export function readStoredLocale(): MenuLocale | undefined {
  try {
    const value = window.localStorage.getItem(LOCALE_STORAGE_KEY)
    return isMenuLocale(value) ? value : undefined
  } catch {
    return undefined
  }
}

export function storeLocale(locale: MenuLocale): void {
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale)
  } catch {
    // Storage can be blocked (private mode); the choice then lasts the visit.
  }
}

function readBrowserLanguages(): string[] {
  if (typeof navigator === 'undefined') return []
  if (Array.isArray(navigator.languages) && navigator.languages.length > 0) {
    return [...navigator.languages]
  }
  return navigator.language ? [navigator.language] : []
}

export function resolveInitialLocale(restaurantDefault?: unknown): MenuLocale {
  return resolveMenuLocale({
    stored: readStoredLocale(),
    browserLanguages: readBrowserLanguages(),
    restaurantDefault,
  })
}
