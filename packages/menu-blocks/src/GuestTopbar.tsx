import { Globe, Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { MENU_LOCALE_LABELS, t, type MenuLocale } from './i18n'
import type { PublicMenuPayload } from './payload'

/** Height of the compact header; sticky navigation sits right under it. */
export const TOPBAR_HEIGHT = 56

/**
 * Search and language buttons in the top right corner. Once the full header
 * scrolls away, they sit on a compact bar with the logo and name.
 */
export function GuestTopbar({
  restaurant,
  locale,
  locales,
  onLocaleChange,
  onSearch,
}: {
  restaurant: PublicMenuPayload['restaurant']
  locale: MenuLocale
  locales: readonly MenuLocale[]
  onLocaleChange: (locale: MenuLocale) => void
  onSearch: (trigger: HTMLButtonElement) => void
}) {
  const [compact, setCompact] = useState(false)

  useEffect(() => {
    const update = () => {
      const header = document.querySelector('.menu-layout .restaurant-header')
      setCompact(
        header
          ? header.getBoundingClientRect().bottom < TOPBAR_HEIGHT && window.scrollY > 0
          : window.scrollY > TOPBAR_HEIGHT,
      )
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])

  return (
    <div className={compact ? 'menu-topbar is-compact' : 'menu-topbar'}>
      {compact && (
        <p className="menu-topbar-title">
          {restaurant.logo && (
            <img src={restaurant.logo} alt="" width="36" height="36" />
          )}
          <span>{restaurant.name}</span>
        </p>
      )}
      <div className="menu-topbar-actions">
        {locales.length > 1 && (
          <LanguageMenu locale={locale} locales={locales} onChange={onLocaleChange} />
        )}
        <button
          type="button"
          className="menu-topbar-button"
          aria-haspopup="dialog"
          aria-label={t(locale, 'searchLabel')}
          onClick={(event) => onSearch(event.currentTarget)}
        >
          <Search aria-hidden size={18} />
        </button>
      </div>
    </div>
  )
}

function LanguageMenu({
  locale,
  locales,
  onChange,
}: {
  locale: MenuLocale
  locales: readonly MenuLocale[]
  onChange: (locale: MenuLocale) => void
}) {
  const [open, setOpen] = useState(false)
  const container = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div ref={container} className="menu-language">
      <button
        type="button"
        className="menu-topbar-button menu-language-button"
        aria-expanded={open}
        aria-label={t(locale, 'languageSwitcher')}
        onClick={() => setOpen((current) => !current)}
      >
        <Globe aria-hidden size={16} />
        <span aria-hidden>{MENU_LOCALE_LABELS[locale]}</span>
      </button>
      {open && (
        <div
          role="radiogroup"
          aria-label={t(locale, 'languageSwitcher')}
          className="menu-language-options"
        >
          {locales.map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={value === locale}
              onClick={() => {
                onChange(value)
                setOpen(false)
              }}
            >
              {MENU_LOCALE_LABELS[value]}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
