import { useEffect, useLayoutEffect, useState } from 'react'
import {
  MENU_LOCALES,
  MenuRenderer,
  menuItemCodes,
  menuPageColor,
  t,
  type MenuLocale,
} from '@ury/menu-blocks'
import { readBootPayload } from './lib/boot'
import { resolveInitialLocale, storeLocale } from './lib/locale'

type AppProps = {
  rawPayload: unknown
}

function App({ rawPayload }: AppProps) {
  const payload = readBootPayload(rawPayload)
  const [locale, setLocale] = useState<MenuLocale>(() =>
    resolveInitialLocale(payload?.restaurant.default_locale),
  )

  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  // The menu is a centered column: continue its color to the page edges.
  const pageColor = payload ? menuPageColor(payload.layout) : undefined
  useLayoutEffect(() => {
    document.documentElement.style.backgroundColor = pageColor ?? ''
  }, [pageColor])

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
  const isEmpty = menuItemCodes(payload.layout.nodes, payload.catalog.items).size === 0

  return (
    <main className="public-menu">
      {/* Every UI locale is offered: untranslated content keeps its source text. */}
      <MenuRenderer
        locale={locale}
        payload={payload}
        guest={{ locales: MENU_LOCALES, onLocaleChange: changeLocale }}
      />
      {isEmpty && <p className="menu-empty">{t(locale, 'emptyMenu')}</p>}
    </main>
  )
}

export default App
