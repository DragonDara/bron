import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { MenuRenderer } from './MenuRenderer'
import type { PublicMenuPayload } from './payload'

const payload: PublicMenuPayload = {
  restaurant: {
    name: 'Pilgrim',
    slug: 'thetoch',
    description: null,
    logo: null,
    banner: null,
    phone: null,
    address: {},
    currency: 'KZT',
  },
  layout: {
    title: 'Main',
    version: 2,
    nodes: {
      ROOT: {
        type: { resolvedName: 'ContainerBlock' },
        props: { backgroundColor: { r: 255, g: 255, b: 255, a: 1 } },
        nodes: ['header', 'category'],
      },
      header: {
        type: { resolvedName: 'HeaderBlock' },
        props: { showLogo: false, showBanner: false },
        nodes: [],
      },
      category: {
        type: { resolvedName: 'CategoryBlock' },
        props: { course: 'Dinner', showImage: false },
        nodes: [],
      },
    },
  },
  catalog: {
    courses: [
      {
        name: 'Dinner',
        course: 'Dinner menu',
        icon: null,
        cover_image: null,
        sort_order: 0,
      },
      {
        name: 'Drinks',
        course: 'Drinks',
        icon: null,
        cover_image: null,
        sort_order: 1,
      },
    ],
    items: [
      {
        item_code: 'SOUP',
        name: 'Soup',
        description: null,
        image: null,
        allergens: null,
        ingredients: [],
        price: 1800,
        course: 'Dinner',
        featured: false,
        variants: [],
      },
      {
        item_code: 'TEA',
        name: 'Tea',
        description: null,
        image: null,
        allergens: null,
        ingredients: [],
        price: 700,
        course: 'Drinks',
        featured: false,
        variants: [],
      },
    ],
  },
}

describe('MenuRenderer', () => {
  it('rehydrates snapshot blocks from the live catalog and appends missing courses', () => {
    const markup = renderToStaticMarkup(<MenuRenderer payload={payload} />)

    expect(markup).toContain('Dinner menu')
    expect(markup).toContain('Soup')
    expect(markup).toContain('Drinks')
    expect(markup).toContain('Tea')
    expect(markup).toContain('₸')
  })

  it('renders user-authored text as text rather than markup', () => {
    const textPayload = {
      ...payload,
      layout: {
        ...payload.layout,
        nodes: {
          ROOT: {
            type: { resolvedName: 'ContainerBlock' },
            props: {},
            nodes: ['text'],
          },
          text: {
            type: { resolvedName: 'TextElement' },
            props: { text: '<img src=x onerror=alert(1)>' },
            nodes: [],
          },
        },
      },
    }
    const markup = renderToStaticMarkup(
      <MenuRenderer payload={textPayload} />,
    )

    expect(markup).toContain('&lt;img src=x onerror=alert(1)&gt;')
    expect(markup).not.toContain('<img src=x')
  })

  it('applies safe published font and color themes', () => {
    const themedPayload: PublicMenuPayload = {
      ...payload,
      layout: {
        ...payload.layout,
        themes: {
          font: {
            name: 'SERIF',
            value: { fontText: 'Georgia', fontDisplay: 'Georgia' },
          },
          color: {
            name: 'LIGHT',
            value: {
              surfaceColor: '#ffffff',
              textColor: '#123456',
              accentColor: '#654321',
            },
          },
        },
      },
    }

    const markup = renderToStaticMarkup(
      <MenuRenderer payload={themedPayload} />,
    )

    expect(markup).toContain('--menu-font-text:Georgia')
    expect(markup).toContain('--menu-color-text:#123456')
    expect(markup).toContain('--menu-color-surface:#ffffff')
  })

  it('skips hidden blocks without re-appending their course', () => {
    const hiddenPayload: PublicMenuPayload = {
      ...payload,
      layout: {
        ...payload.layout,
        nodes: {
          ...payload.layout.nodes,
          category: {
            ...(payload.layout.nodes.category as Record<string, unknown>),
            hidden: true,
          },
        },
      },
    }

    const markup = renderToStaticMarkup(
      <MenuRenderer payload={hiddenPayload} />,
    )

    expect(markup).not.toContain('Dinner menu')
    expect(markup).not.toContain('Soup')
    expect(markup).toContain('Tea')
  })

  it('does not expose unsafe theme values as CSS variables', () => {
    const unsafePayload: PublicMenuPayload = {
      ...payload,
      layout: {
        ...payload.layout,
        themes: {
          font: {
            name: 'UNSAFE',
            value: { fontText: 'Arial; color: red' },
          },
          color: {
            name: 'UNSAFE',
            value: {
              surfaceColor: 'url(javascript:alert(1))',
              textColor: 'expression(alert(1))',
            },
          },
        },
      },
    }

    const markup = renderToStaticMarkup(
      <MenuRenderer payload={unsafePayload} />,
    )

    expect(markup).not.toContain('javascript:')
    expect(markup).not.toContain('expression(')
    expect(markup).not.toContain('--menu-font-text:Arial')
  })

  it('renders service availability and opening hours from the public profile', () => {
    const profilePayload: PublicMenuPayload = {
      ...payload,
      restaurant: {
        ...payload.restaurant,
        services: { dine_in: true, takeout: false, delivery: true },
        delivery_fee: 1200,
        opening_hours: {
          timezone: 'Asia/Almaty',
          days: {
            monday: [
              { service: 'All day', opens: '09:00:00', closes: '22:00:00' },
            ],
          },
        },
      },
    }

    const markup = renderToStaticMarkup(
      <MenuRenderer payload={profilePayload} locale="en" />,
    )

    expect(markup).toContain('Dine in')
    expect(markup).toContain('Delivery')
    expect(markup).toContain('Delivery fee:')
    expect(markup).toContain('Opening hours')
    expect(markup).toContain('Monday')
    expect(markup).toContain('09:00–22:00')
  })
})
