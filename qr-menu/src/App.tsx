import { useEffect, useState } from 'react'
import { Input } from '@ury/ui'
import {
  MENU_LOCALES,
  MenuRenderer,
  intlLocale,
  localizePublicMenuPayload,
  menuItemCodes,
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
  const courseNames = new Map(
    localizedPayload.catalog.courses.map((course) => [course.name, course.course]),
  )
  const visibleItems = localizedPayload.catalog.items.filter((item, index) => {
    if (!normalizedQuery) return true
    return [
      item.name,
      item.description ?? '',
      item.allergens ?? '',
      payload.catalog.items[index]?.name ?? '',
      courseNames.get(item.course ?? '') ?? '',
      ...item.ingredients,
      ...item.variants.map((variant) => variant.name),
    ]
      .join(' ')
      .toLocaleLowerCase(searchLocale)
      .includes(normalizedQuery)
  })
  const onMenu = menuItemCodes(
    localizedPayload.layout.nodes,
    localizedPayload.catalog.items,
  )
  const hasResults = visibleItems.some((item) => onMenu.has(item.item_code))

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

      {!hasResults && (
        <p className="menu-empty">
          {query ? t(locale, 'noResults') : t(locale, 'emptyMenu')}
        </p>
      )}

    </main>
  )
}

export default App
