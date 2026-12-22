import { cleanup, fireEvent, render, screen } from '@testing-library/react'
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
    nodes: {},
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

  it('renders snapshot blocks and appends courses missing from the snapshot', () => {
    const snapshotPayload = {
      ...payload,
      layout: {
        ...payload.layout,
        nodes: {
          ROOT: {
            type: { resolvedName: 'ContainerBlock' },
            props: {},
            nodes: ['header', 'category'],
          },
          header: {
            type: { resolvedName: 'HeaderBlock' },
            props: { showLogo: false, showBanner: false },
            nodes: [],
          },
          category: {
            type: { resolvedName: 'CategoryBlock' },
            props: { course: 'Основные блюда', showImage: false },
            nodes: [],
          },
        },
      },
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
    expect(screen.getByRole('heading', { name: 'Напитки' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Чай' })).toBeInTheDocument()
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

    fireEvent.click(screen.getByRole('radio', { name: 'Eng' }))

    expect(screen.getByRole('heading', { name: 'Burger' })).toBeInTheDocument()
    expect(screen.getByText('Ingredients: Говядина')).toBeInTheDocument()
    expect(
      screen.getByRole('radiogroup', { name: 'Menu language' }),
    ).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('en')
    expect(window.localStorage.getItem('ury.qrMenu.locale')).toBe('en')

    fireEvent.click(screen.getByRole('radio', { name: 'Қаз' }))

    expect(screen.getByText('Құрамы: Говядина')).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Сиыр етінен бургер' }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Мәзірден іздеу')).toBeInTheDocument()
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

    expect(screen.getByText('В зале')).toBeInTheDocument()
    expect(screen.getByText('Самовывоз')).toBeInTheDocument()
    expect(screen.getByText(/Стоимость доставки:/)).toBeInTheDocument()
    expect(screen.getByText('Часы работы')).toBeInTheDocument()
    expect(screen.getByText('Понедельник')).toBeInTheDocument()
    expect(screen.getByText(/09:00–22:00/)).toBeInTheDocument()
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

  it('shows an explicit state for an invalid boot payload', () => {
    render(<App rawPayload={{ restaurant: {} }} />)

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Не удалось загрузить меню.',
    )
  })
})
