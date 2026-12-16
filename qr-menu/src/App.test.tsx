import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import App from './App'

afterEach(cleanup)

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
    expect(screen.getByText(/2.?500 KZT/)).toBeInTheDocument()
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

  it('shows an explicit state for an invalid boot payload', () => {
    render(<App rawPayload={{ restaurant: {} }} />)

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Не удалось загрузить меню.',
    )
  })
})
