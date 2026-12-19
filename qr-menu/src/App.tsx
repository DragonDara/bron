import { useEffect, useState } from 'react'
import { Input } from '@ury/ui'
import {
  MENU_LOCALES,
  MenuRenderer,
  intlLocale,
  localizePublicMenuPayload,
  t,
  type MenuLocale,
} from '@ury/menu-blocks'
import { LanguageSwitcher } from './components/LanguageSwitcher'
import { readBootPayload } from './lib/boot'
import { resolveInitialLocale, storeLocale } from './lib/locale'

type AppProps = {
  rawPayload: unknown
}

function App({ rawPayload }: AppProps) {
  const [query, setQuery] = useState('')
  const payload = readBootPayload(rawPayload)
  const [locale, setLocale] = useState<MenuLocale>(() =>
    resolveInitialLocale(payload?.restaurant.default_locale),
  )

  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  if (!payload) {
    return (
      <main className="menu-state" role="alert">
        {t(locale, 'loadError')}
      </main>
    )
  }

  const changeLocale = (nextLocale: MenuLocale) => {
    setLocale(nextLocale)
    storeLocale(nextLocale)
  }

  // Every UI locale is offered: labels are fully translated and content
  // without a published translation falls back to its source text.
  const localizedPayload = localizePublicMenuPayload(payload, locale)
  const searchLocale = intlLocale(locale)
  const normalizedQuery = query.trim().toLocaleLowerCase(searchLocale)
  const visibleItems = localizedPayload.catalog.items.filter((item, index) => {
    if (!normalizedQuery) return true

    return [
      item.name,
      item.description ?? '',
      item.allergens ?? '',
      payload.catalog.items[index]?.name ?? '',
      ...item.ingredients,
      ...item.variants.map((variant) => variant.name),
    ]
      .join(' ')
      .toLocaleLowerCase(searchLocale)
      .includes(normalizedQuery)
  })

  return (
    <main className="public-menu">
      <MenuRenderer
        locale={locale}
        payload={{
          ...localizedPayload,
          catalog: { ...localizedPayload.catalog, items: visibleItems },
        }}
        toolbar={
          <div className="menu-toolbar">
            <LanguageSwitcher
              locale={locale}
              locales={MENU_LOCALES}
              onChange={changeLocale}
            />
            <label className="menu-search">
              <span>{t(locale, 'searchLabel')}</span>
              <Input
                variant="search"
                size="lg"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t(locale, 'searchPlaceholder')}
              />
            </label>
          </div>
        }
      />

      {visibleItems.length === 0 && (
        <p className="menu-empty">
          {query ? t(locale, 'noResults') : t(locale, 'emptyMenu')}
        </p>
      )}

      <footer className="menu-footer">
        <span />
        <a href="https://qrmenu.bron.cafe" target="_blank" rel="noreferrer">
          {t(locale, 'poweredBy')}
        </a>
      </footer>
    </main>
  )
}

export default App
