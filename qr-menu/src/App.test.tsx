import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'

beforeEach(() => {
  window.localStorage.clear()
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['ru-RU'])
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const payload = {
  restaurant: {
    name: 'TheToch',
    slug: 'thetoch',
    description: 'Кафе',
    logo: null,
    banner: null,
    phone: null,
    address: {},
    currency: 'KZT',
  },
  layout: {
    title: 'Основное меню',
    version: 2,
    nodes: {
      ROOT: {
        type: { resolvedName: 'ContainerBlock' },
        props: {},
        nodes: ['header', 'category'],
      },
      header: {
        type: { resolvedName: 'HeaderBlock' },
        props: { showLogo: false, showBanner: false, showAddress: true },
        nodes: [],
      },
      category: {
        type: { resolvedName: 'CategoryBlock' },
        props: { course: 'Основные блюда', showImage: false, showDescription: true },
        nodes: [],
      },
    },
  },
  catalog: {
    courses: [
      {
        name: 'Основные блюда',
        course: 'Основные блюда',
        icon: null,
        cover_image: null,
        sort_order: 0,
      },
    ],
    items: [
      {
        item_code: 'BURGER',
        name: 'Бургер',
        description: 'Говядина и овощи',
        image: null,
        allergens: null,
        ingredients: ['Говядина'],
        price: 2500,
        course: 'Основные блюда',
        featured: false,
        variants: [],
      },
    ],
  },
}

describe('QR menu', () => {
  it('renders the restaurant and live catalog from its boot payload', () => {
    render(<App rawPayload={payload} />)

    expect(screen.getByRole('heading', { name: 'TheToch' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Бургер' })).toBeInTheDocument()
    expect(screen.getByText(/Состав: Говядина/)).toBeInTheDocument()
    expect(screen.getByText(/2.?500 ₸/)).toBeInTheDocument()
  })

  it('continues the menu color to the page edges', () => {
    const page = document.documentElement
    const themes = {
      font: { name: 'Default', value: {} },
      color: { name: 'Carbon', value: { surfaceColor: '#131210' } },
    }
    const { rerender } = render(
      <App rawPayload={{ ...payload, layout: { ...payload.layout, themes } }} />,
    )
    expect(page).toHaveStyle({ backgroundColor: '#131210' })

    const ROOT = { ...payload.layout.nodes.ROOT, props: { backgroundColor: '#ffeedd' } }
    const nodes = { ...payload.layout.nodes, ROOT }
    rerender(<App rawPayload={{ ...payload, layout: { ...payload.layout, themes, nodes } }} />)
    expect(page).toHaveStyle({ backgroundColor: '#ffeedd' })

    rerender(<App rawPayload={payload} />)
    expect(page.style.backgroundColor).toBe('')
  })

  it('appends courses the layout does not place and finds them in search (AC-1.7)', () => {
    const snapshotPayload = {
      ...payload,
      catalog: {
        courses: [
          ...payload.catalog.courses,
          {
            name: 'Напитки',
            course: 'Напитки',
            icon: null,
            cover_image: null,
            sort_order: 1,
          },
        ],
        items: [
          ...payload.catalog.items,
          {
            item_code: 'TEA',
            name: 'Чай',
            description: null,
            image: null,
            allergens: null,
            ingredients: [],
            price: 500,
            course: 'Напитки',
            featured: false,
            variants: [],
          },
        ],
      },
    }

    render(<App rawPayload={snapshotPayload} />)

    expect(screen.getByRole('heading', { name: 'Бургер' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Чай' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Поиск по меню' }))
    const search = screen.getByRole('dialog', { name: 'Поиск по меню' })
    fireEvent.change(within(search).getByRole('searchbox'), { target: { value: 'Чай' } })

    expect(within(search).getByRole('button', { name: /Чай/ })).toBeInTheDocument()
  })

  it('finds a dish despite a typo and opens it from the results', () => {
    render(<App rawPayload={payload} />)

    fireEvent.click(screen.getByRole('button', { name: 'Поиск по меню' }))
    const search = screen.getByRole('dialog', { name: 'Поиск по меню' })
    fireEvent.change(within(search).getByRole('searchbox'), {
      target: { value: 'бурегр' },
    })
    const result = within(search).getByRole('button', { name: /Бургер/ })
    expect(result).toHaveTextContent(/2.?500 ₸/)

    fireEvent.click(result)
    const details = screen.getByRole('dialog', { name: 'Бургер' })
    fireEvent.click(within(details).getByRole('button', { name: 'Закрыть' }))
    expect(screen.queryByRole('dialog', { name: 'Бургер' })).not.toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows one card for a section split into two blocks', () => {
    const course = (name: string) => ({
      name,
      course: name,
      icon: null,
      cover_image: null,
      sort_order: 0,
    })
    const item = (name: string) => ({
      ...payload.catalog.items[0],
      item_code: name,
      name: `${name} dish`,
      course: name,
    })
    const section = (title: string, child: string) => ({
      type: { resolvedName: 'MenuSectionBlock' },
      props: { title },
      nodes: [child],
    })
    const category = (name: string) => ({
      type: { resolvedName: 'CategoryBlock' },
      props: { course: name },
      nodes: [],
    })

    render(
      <App
        rawPayload={{
          ...payload,
          layout: {
            ...payload.layout,
            nodes: {
              ROOT: {
                type: { resolvedName: 'ContainerBlock' },
                props: {},
                nodes: ['nav', 's1', 's2', 's3'],
              },
              nav: { type: { resolvedName: 'NavigatorBlock' }, props: {}, nodes: [] },
              s1: section('Кухня', 'a'),
              s2: section('Бар', 'b'),
              s3: section('Кухня', 'c'),
              a: category('Супы'),
              b: category('Вино'),
              c: category('Десерты'),
            },
          },
          catalog: {
            courses: [course('Супы'), course('Вино'), course('Десерты')],
            items: [item('Супы'), item('Вино'), item('Десерты')],
          },
        }}
      />,
    )

    const nav = screen.getByRole('navigation', { name: 'Разделы меню' })
    expect(within(nav).getAllByRole('link', { name: 'Кухня' })).toHaveLength(1)
    expect(within(nav).getByRole('link', { name: 'Десерты' })).toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: 'Вино' })).not.toBeInTheDocument()
  })

  it('switches the page between the URY item groups', () => {
    const course = (name: string, section: string) => ({
      name,
      course: name,
      icon: null,
      cover_image: null,
      sort_order: 0,
      section: { name: section, title: section, image: null },
    })
    const item = (name: string) => ({
      ...payload.catalog.items[0],
      item_code: name,
      name: `${name} блюдо`,
      course: name,
    })
    render(
      <App
        rawPayload={{
          ...payload,
          layout: {
            ...payload.layout,
            nodes: {
              ROOT: { type: { resolvedName: 'ContainerBlock' }, props: {}, nodes: ['a'] },
              a: {
                type: { resolvedName: 'CategoryBlock' },
                props: { course: 'Роллы' },
                nodes: [],
              },
            },
          },
          catalog: {
            courses: [
              course('Роллы', 'МЕНЮ КУХНЯ'),
              course('Вино', 'МЕНЮ БАР'),
              course('Пиво', 'МЕНЮ БАР'),
            ],
            items: [item('Роллы'), item('Вино'), item('Пиво')],
          },
        }}
      />,
    )

    expect(screen.getByText('Роллы блюдо')).toBeInTheDocument()
    expect(screen.queryByText('Вино блюдо')).not.toBeInTheDocument()

    const nav = screen.getByRole('navigation', { name: 'Разделы меню' })
    fireEvent.click(within(nav).getByRole('link', { name: 'Меню Бар' }))

    expect(screen.getByText('Вино блюдо')).toBeInTheDocument()
    expect(screen.queryByText('Роллы блюдо')).not.toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: 'Пиво' })).toBeInTheDocument()

    // The full list also reaches categories of the other section.
    fireEvent.click(within(nav).getByRole('button', { name: 'Все разделы' }))
    fireEvent.click(within(nav).getByRole('link', { name: 'Роллы' }))
    expect(screen.getByText('Роллы блюдо')).toBeInTheDocument()
  })

  it('credits Bron and shows when the menu was last published', () => {
    render(
      <App
        rawPayload={{
          ...payload,
          layout: { ...payload.layout, updated_at: '2026-01-15' },
        }}
      />,
    )

    expect(screen.getByRole('contentinfo')).toHaveTextContent(
      /Обновлено 15 января 2026.*Сделано на Bron/,
    )
  })

  it('switches UI labels and dish names to the chosen language', () => {
    render(
      <App
        rawPayload={{
          ...payload,
          translations: {
            items: {
              BURGER: {
                en: { name: 'Burger' },
                kk: { name: 'Сиыр етінен бургер' },
              },
            },
            courses: {},
            restaurant: {},
          },
          locales: ['en', 'kk'],
        }}
      />,
    )

    const chooseLanguage = (button: string, option: string) => {
      fireEvent.click(screen.getByRole('button', { name: button }))
      fireEvent.click(screen.getByRole('radio', { name: option }))
    }

    chooseLanguage('Язык меню', 'Eng')

    expect(screen.getByRole('heading', { name: 'Burger' })).toBeInTheDocument()
    expect(screen.getByText('Ingredients: Говядина')).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('en')
    expect(window.localStorage.getItem('ury.qrMenu.locale')).toBe('en')

    chooseLanguage('Menu language', 'Қаз')

    expect(screen.getByText('Құрамы: Говядина')).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Сиыр етінен бургер' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Мәзірден іздеу' })).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('kk')
  })

  it('opens accessible item details and shows public services and hours', () => {
    render(
      <App
        rawPayload={{
          ...payload,
          restaurant: {
            ...payload.restaurant,
            services: { dine_in: true, takeout: true, delivery: true },
            delivery_fee: 750,
            opening_hours: {
              timezone: 'Asia/Almaty',
              days: {
                monday: [
                  {
                    service: 'All day',
                    opens: '09:00:00',
                    closes: '22:00:00',
                  },
                ],
              },
            },
          },
        }}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: /^Часы и контакты/ }))
    const info = screen.getByRole('dialog', { name: 'TheToch' })
    expect(info).toHaveTextContent('В зале')
    expect(info).toHaveTextContent('Самовывоз')
    expect(info).not.toHaveTextContent('Стоимость доставки')
    expect(info).toHaveTextContent('Часы работы')
    expect(info).toHaveTextContent('Понедельник')
    expect(info).toHaveTextContent('09:00–22:00')
    fireEvent.click(within(info).getByRole('button', { name: 'Закрыть' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: /Bron/i }),
    ).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Подробнее о блюде: Бургер' }))
    const dialog = screen.getByRole('dialog', { name: 'Бургер' })
    expect(dialog).toHaveTextContent('Говядина и овощи')
    expect(dialog).toHaveTextContent('Состав: Говядина')

    fireEvent.click(screen.getByRole('button', { name: 'Закрыть' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Подробнее о блюде: Бургер' }),
    ).toHaveFocus()
  })

  it('hides the dish description everywhere until its block turns it on', () => {
    const category = {
      ...payload.layout.nodes.category,
      props: { course: 'Основные блюда' },
    }
    const nodes = { ...payload.layout.nodes, category }
    render(<App rawPayload={{ ...payload, layout: { ...payload.layout, nodes } }} />)

    fireEvent.click(screen.getByRole('button', { name: 'Подробнее о блюде: Бургер' }))
    expect(screen.getByRole('dialog', { name: 'Бургер' })).toBeInTheDocument()
    expect(screen.queryByText('Говядина и овощи')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Закрыть' }))

    fireEvent.click(screen.getByRole('button', { name: 'Поиск по меню' }))
    const search = screen.getByRole('dialog', { name: 'Поиск по меню' })
    fireEvent.change(within(search).getByRole('searchbox'), { target: { value: 'Бургер' } })
    expect(within(search).getByRole('button', { name: /Бургер/ })).toBeInTheDocument()
    expect(screen.queryByText('Говядина и овощи')).not.toBeInTheDocument()
  })

  it('shows an explicit state for an invalid boot payload', () => {
    render(<App rawPayload={{ restaurant: {} }} />)

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Не удалось загрузить меню.',
    )
  })
})
