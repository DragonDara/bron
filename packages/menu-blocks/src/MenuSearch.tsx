import { ImageIcon, Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { formatPrice } from './format'
import { t, type MenuLocale } from './i18n'
import type { PublicMenuPayload } from './payload'
import { fuzzySearch } from './search'

type MenuItem = PublicMenuPayload['catalog']['items'][number]

export interface SearchEntry {
  item: MenuItem
  /** Category name and the untranslated item name, so both can be typed. */
  course: string
  sourceName: string
}

function resultPrice(
  item: MenuItem,
  currency: string | null,
  locale: MenuLocale,
): string {
  const prices = [item.price, ...item.variants.map((variant) => variant.price)].filter(
    (price) => price > 0,
  )
  if (!prices.length) return t(locale, 'askWaiter')
  const value = formatPrice(Math.min(...prices), currency, locale)
  return item.variants.length ? t(locale, 'priceFrom', { value }) : value
}

export function MenuSearchDialog({
  entries,
  currency,
  locale,
  covered,
  onSelect,
  onClose,
}: {
  entries: SearchEntry[]
  currency: string | null
  locale: MenuLocale
  /** Another dialog is on top and handles Escape itself. */
  covered: boolean
  onSelect: (item: MenuItem, trigger: HTMLButtonElement) => void
  onClose: () => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const results = fuzzySearch(entries, query, ({ item, course, sourceName }) => [
    { text: `${item.name} ${sourceName}`, weight: 1 },
    { text: course, weight: 0.6 },
    { text: item.variants.map((variant) => variant.name).join(' '), weight: 0.5 },
    { text: item.ingredients.join(' '), weight: 0.4 },
    { text: item.description ?? '', weight: 0.4 },
    { text: item.allergens ?? '', weight: 0.3 },
  ])

  useEffect(() => {
    input.current?.focus()
  }, [])

  useEffect(() => {
    if (covered) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [covered, onClose])

  return (
    <div
      className="menu-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className="menu-item-dialog menu-search-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="menu-search-title"
      >
        <button
          className="menu-dialog-close"
          type="button"
          aria-label={t(locale, 'closeDetails')}
          onClick={onClose}
        >
          ×
        </button>
        <h2 id="menu-search-title">{t(locale, 'searchLabel')}</h2>
        <label className="menu-search-field">
          <Search aria-hidden size={16} />
          <span className="menu-visually-hidden">{t(locale, 'searchLabel')}</span>
          <input
            ref={input}
            type="search"
            enterKeyHint="search"
            value={query}
            placeholder={t(locale, 'searchPlaceholder')}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        {query.trim() && !results.length && <p>{t(locale, 'noResults')}</p>}
        <ul className="menu-search-results">
          {results.map(({ item }) => (
            <li key={item.item_code}>
              <button
                type="button"
                onClick={(event) => onSelect(item, event.currentTarget)}
              >
                {item.image ? (
                  <img src={item.image} alt="" width="48" height="48" loading="lazy" />
                ) : (
                  <span className="menu-search-placeholder" aria-hidden="true">
                    <ImageIcon size={18} />
                  </span>
                )}
                <span className="menu-search-text">
                  <span className="menu-search-name">{item.name}</span>
                  {item.description && (
                    <span className="menu-search-description">{item.description}</span>
                  )}
                  <span className="menu-search-price">
                    {resultPrice(item, currency, locale)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
