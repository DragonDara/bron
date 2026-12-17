import { useState } from 'react'
import { Input } from '@ury/ui'
import { MenuRenderer } from '@ury/menu-blocks'
import { readBootPayload } from './lib/boot'

type AppProps = {
  rawPayload: unknown
}

function App({ rawPayload }: AppProps) {
  const [query, setQuery] = useState('')
  const payload = readBootPayload(rawPayload)

  if (!payload) {
    return (
      <main className="menu-state" role="alert">
        Не удалось загрузить меню. Обновите страницу или обратитесь в ресторан.
      </main>
    )
  }

  const normalizedQuery = query.trim().toLocaleLowerCase('ru-RU')
  const visibleItems = payload.catalog.items.filter((item) => {
    if (!normalizedQuery) return true

    return [
      item.name,
      item.description ?? '',
      item.allergens ?? '',
      ...item.ingredients,
      ...item.variants.map((variant) => variant.name),
    ]
      .join(' ')
      .toLocaleLowerCase('ru-RU')
      .includes(normalizedQuery)
  })

  return (
    <main className="public-menu">
      <MenuRenderer
        payload={{
          ...payload,
          catalog: { ...payload.catalog, items: visibleItems },
        }}
        toolbar={
          <label className="menu-search">
            <span>Поиск по меню</span>
            <Input
              variant="search"
              size="lg"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Найти блюдо или ингредиент"
            />
          </label>
        }
      />

      {visibleItems.length === 0 && (
        <p className="menu-empty">
          {query ? 'Ничего не найдено.' : 'В меню пока нет блюд.'}
        </p>
      )}

      <footer className="menu-footer">
        <span />
        <a href="https://qrmenu.bron.cafe" target="_blank" rel="noreferrer">
          Сделано на Bron
        </a>
      </footer>
    </main>
  )
}

export default App
