import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { MenuRenderer, menuItemCodes } from './MenuRenderer'
import { collectMenuFonts } from './fonts'
import { openingStatus } from './opening-hours'
import type { PublicMenuPayload } from './payload'
import { formatPhone, RestaurantInfoDialog } from './RestaurantInfo'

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

function withNodes(nodes: Record<string, unknown>): PublicMenuPayload {
  return { ...payload, layout: { ...payload.layout, nodes } }
}

describe('MenuRenderer', () => {
  it('shows the restaurant website as an icon link', () => {
    const html = renderToStaticMarkup(
      <MenuRenderer
        payload={{
          ...withNodes({
            ROOT: {
              type: { resolvedName: 'ContainerBlock' },
              props: {},
              nodes: ['header'],
            },
            header: {
              type: { resolvedName: 'HeaderBlock' },
              props: { showSocialMedia: true },
              nodes: [],
            },
          }),
          restaurant: { ...payload.restaurant, website: 'https://example.com' },
        }}
        locale="ru"
      />,
    )

    expect(html).toMatch(
      /<a href="https:\/\/example\.com\/?"[^>]*aria-label="Сайт"[^>]*><svg/,
    )
    expect(html).not.toContain('>Сайт<')
  })

  it('appends courses the layout does not place yet, after the placed blocks (AC-1.7)', () => {
    const markup = renderToStaticMarkup(<MenuRenderer payload={payload} />)

    expect(markup).toContain('Dinner menu')
    expect(markup).toContain('Soup')
    expect(markup).toContain('Tea')
    expect(markup.indexOf('Dinner menu')).toBeLessThan(markup.indexOf('Drinks'))
    expect(markup).toContain('id="menu-course-Drinks"')
    expect(markup).toContain('₸')
  })

  it('shows descriptions only where a block turns them on', () => {
    const described = {
      ...payload,
      catalog: {
        ...payload.catalog,
        items: payload.catalog.items.map((item) => ({ ...item, description: `About ${item.name}` })),
      },
    }
    const markup = (blocks: Record<string, unknown>) =>
      renderToStaticMarkup(
        <MenuRenderer
          payload={{
            ...described,
            layout: { ...described.layout, nodes: { ...described.layout.nodes, ...blocks } },
          }}
        />,
      )
    const category = (showDescription?: boolean) => ({
      category: {
        type: { resolvedName: 'CategoryBlock' },
        props: { course: 'Dinner', showDescription },
        nodes: [],
      },
    })

    for (const off of [markup({}), markup(category(false))]) {
      expect(off).toContain('Soup')
      expect(off).not.toContain('About')
    }

    const on = markup(category(true))
    expect(on).toContain('About Soup')
    // The appended Drinks course copies the first category's style.
    expect(on).toContain('About Tea')

    const tea = markup({
      ROOT: {
        type: { resolvedName: 'ContainerBlock' },
        props: {},
        nodes: ['category', 'tea'],
      },
      tea: {
        type: { resolvedName: 'ItemBlock' },
        props: { item_code: 'TEA', showDescription: true },
        nodes: [],
      },
    })
    expect(tea).toContain('About Tea')
    expect(tea).not.toContain('About Soup')
  })

  it('keeps a hidden category off the page instead of appending it', () => {
    const markup = renderToStaticMarkup(
      <MenuRenderer
        payload={withNodes({
          ...payload.layout.nodes,
          ROOT: {
            type: { resolvedName: 'ContainerBlock' },
            props: {},
            nodes: ['header', 'category', 'drinks'],
          },
          drinks: {
            type: { resolvedName: 'CategoryBlock' },
            props: { course: 'Drinks' },
            hidden: true,
          },
        })}
      />,
    )

    expect(markup).toContain('Soup')
    expect(markup).not.toContain('Tea')
  })

  it('lists navigator links in page order, including headings', () => {
    const navigatorPayload = withNodes({
      ROOT: {
        type: { resolvedName: 'ContainerBlock' },
        props: {},
        nodes: ['navigator', 'drinks', 'heading', 'dinner'],
      },
      navigator: { type: { resolvedName: 'NavigatorBlock' } },
      drinks: {
        type: { resolvedName: 'CategoryBlock' },
        props: { course: 'Drinks' },
      },
      heading: {
        type: { resolvedName: 'HeadingElement' },
        props: { text: 'Evening' },
      },
      dinner: {
        type: { resolvedName: 'CategoryBlock' },
        props: { course: 'Dinner' },
      },
    })

    const markup = renderToStaticMarkup(
      <MenuRenderer payload={navigatorPayload} />,
    )
    const navigator = markup.slice(
      markup.indexOf('<nav'),
      markup.indexOf('</nav>'),
    )

    expect(navigator.match(/>[^<>]+<\/a>/g)).toEqual([
      '>Drinks</a>',
      '>Evening</a>',
      '>Dinner menu</a>',
    ])
    expect(markup).toContain('href="#menu-heading-heading"')
    expect(markup).toContain('id="menu-heading-heading"')
  })

  it('draws heading shapes and background patterns stored by Biztro', () => {
    const styledPayload = withNodes({
      ROOT: {
        type: { resolvedName: 'ContainerBlock' },
        props: { backgroundImage: 'noise.svg' },
        nodes: ['dinner'],
      },
      dinner: {
        type: { resolvedName: 'CategoryBlock' },
        props: {
          course: 'Dinner',
          categoryHeadingShape: 'ribbon',
          categoryHeadingBgColor: '#a7a03f',
          itemFontFamily: 'Source Sans 3',
        },
      },
    })

    const markup = renderToStaticMarkup(
      <MenuRenderer payload={styledPayload} />,
    )

    expect(markup).toContain('heading-shape heading-shape-ribbon')
    expect(markup).toContain('--heading-bg-color:#a7a03f')
    expect(markup).toMatch(/background-image:url\([^)]*noise/)
    expect(markup).toContain('font-family:&quot;Source Sans 3&quot;')
  })

  describe('URY item group sections', () => {
    const group = (name: string, image: string | null = null) => ({
      name,
      title: name,
      image,
    })
    const grouped = (
      nodes: Record<string, unknown>,
      sections: Array<ReturnType<typeof group> | null>,
    ): PublicMenuPayload => {
      const base = withNodes(nodes)
      return {
        ...base,
        catalog: {
          ...base.catalog,
          courses: base.catalog.courses.map((course, index) => ({
            ...course,
            section: sections[index],
          })),
        },
      }
    }
    const nodes = {
      ROOT: {
        type: { resolvedName: 'ContainerBlock' },
        props: {},
        nodes: ['header', 'dinner', 'heading', 'drinks'],
      },
      header: { type: { resolvedName: 'HeaderBlock' } },
      dinner: { type: { resolvedName: 'CategoryBlock' }, props: { course: 'Dinner' } },
      heading: { type: { resolvedName: 'HeadingElement' }, props: { text: 'Cheers' } },
      drinks: { type: { resolvedName: 'CategoryBlock' }, props: { course: 'Drinks' } },
    }

    it('adds cards without a navigation block and shows only the first section', () => {
      const markup = renderToStaticMarkup(
        <MenuRenderer payload={grouped(nodes, [group('МЕНЮ КУХНЯ'), group('МЕНЮ БАР', '/files/bar.jpg')])} />,
      )

      expect(markup.match(/menu-section-card"/g)).toHaveLength(2)
      expect(markup).toContain('Меню Кухня')
      expect(markup).toContain('src="/files/bar.jpg"')
      expect(markup).toContain('id="menu-course-Dinner"')
      expect(markup).not.toContain('id="menu-course-Drinks"')
      expect(markup).not.toContain('Cheers')
    })

    it('puts categories missing from the layout under their own section', () => {
      const markup = renderToStaticMarkup(
        <MenuRenderer
          payload={grouped(
            { ...nodes, ROOT: { ...nodes.ROOT, nodes: ['header', 'dinner'] }, drinks: undefined },
            [group('Kitchen'), group('Bar')],
          )}
        />,
      )

      expect(markup.match(/menu-section-card"/g)).toHaveLength(2)
      expect(markup).not.toContain('id="menu-course-Drinks"')
    })

    it('keeps categories without a section on every page', () => {
      const markup = renderToStaticMarkup(
        <MenuRenderer payload={grouped(nodes, [null, group('Bar')])} />,
      )

      expect(markup).not.toContain('menu-section-card')
      expect(markup).toContain('id="menu-course-Dinner"')
      expect(markup).toContain('id="menu-course-Drinks"')
    })

    it('shows everything when the navigation is hidden in the editor', () => {
      const markup = renderToStaticMarkup(
        <MenuRenderer
          payload={grouped(
            {
              ...nodes,
              ROOT: { ...nodes.ROOT, nodes: ['nav', 'dinner', 'heading', 'drinks'] },
              nav: { type: { resolvedName: 'NavigatorBlock' }, hidden: true },
            },
            [group('Kitchen'), group('Bar')],
          )}
        />,
      )

      expect(markup).not.toContain('menu-section-card')
      expect(markup).toContain('id="menu-course-Drinks"')
    })
  })

  it('groups categories into menu section cards that switch the page', () => {
    const sectionPayload = withNodes({
      ROOT: {
        type: { resolvedName: 'ContainerBlock' },
        props: {},
        nodes: ['navigator', 'food', 'drinks'],
      },
      navigator: { type: { resolvedName: 'NavigatorBlock' } },
      food: {
        type: { resolvedName: 'MenuSectionBlock' },
        props: { title: 'Kitchen', coverImage: '/files/kitchen.jpg' },
        nodes: ['dinner'],
      },
      drinks: {
        type: { resolvedName: 'MenuSectionBlock' },
        props: { title: 'Bar' },
        nodes: ['tea'],
      },
      dinner: { type: { resolvedName: 'CategoryBlock' }, props: { course: 'Dinner' } },
      tea: { type: { resolvedName: 'CategoryBlock' }, props: { course: 'Drinks' } },
    })

    const markup = renderToStaticMarkup(<MenuRenderer payload={sectionPayload} />)
    const navigator = markup.slice(markup.indexOf('<nav'), markup.indexOf('</nav>'))

    expect(navigator).toContain('href="#menu-section-food"')
    expect(navigator).toContain('src="/files/kitchen.jpg"')
    expect(navigator).toContain('>Dinner menu</a>')
    expect(navigator).not.toContain('>Drinks</a>')
    expect(markup).toContain('id="menu-section-food"')
    expect(markup).not.toContain('id="menu-section-drinks"')
  })

  it('returns the items a layout makes visible, appended courses included', () => {
    expect([
      ...menuItemCodes(payload.layout.nodes, payload.catalog.items),
    ].sort()).toEqual(['SOUP', 'TEA'])
  })

  it('collects the web fonts a theme and its blocks need', () => {
    expect(
      collectMenuFonts(
        { fontDisplay: 'Playfair Display', fontText: 'Inter' },
        { dinner: { props: { itemFontFamily: "'Outfit', sans-serif" } } },
      ),
    ).toEqual(['Outfit', 'Playfair Display'])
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

  it('skips hidden blocks', () => {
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
      <MenuRenderer
        payload={{
          ...profilePayload,
          layout: {
            ...profilePayload.layout,
            nodes: {
              ...profilePayload.layout.nodes,
              header: {
                type: { resolvedName: 'HeaderBlock' },
                props: { showAddress: true },
                nodes: [],
              },
            },
          },
        }}
        locale="en"
      />,
    )

    expect(markup).toContain('Hours and contacts:')
    expect(markup).toContain('restaurant-status-dot')
  })

  it('lists every weekday in the hours dialog and labels only split days', () => {
    const markup = renderToStaticMarkup(
      <RestaurantInfoDialog
        locale="en"
        onClose={() => {}}
        restaurant={{
          ...payload.restaurant,
          phone: '87751516189',
          services: { dine_in: true, takeout: false, delivery: true },
          delivery_fee: 0,
          opening_hours: {
            timezone: 'Asia/Almaty',
            days: {
              monday: [{ service: 'Shift', opens: '12:00:00', closes: '04:00:00' }],
              tuesday: [
                { service: 'Lunch', opens: '10:00:00', closes: '15:00:00' },
                { service: 'Dinner', opens: '17:00:00', closes: '23:00:00' },
              ],
            },
          },
        }}
      />,
    )

    expect(markup).not.toContain('Shift')
    expect(markup).toContain('Lunch 10:00–15:00')
    expect(markup).toContain('Sunday')
    expect(markup).toContain('is-day-off')
    expect(markup).not.toMatch(/delivery fee|free delivery/i)
    expect(markup).toContain('+7 775 151 61 89')
    expect(formatPhone('+44 20 7946 0958')).toBe('+44 20 7946 0958')
  })

  it('tells whether the restaurant is open in its own time zone', () => {
    const hours = {
      timezone: 'Asia/Almaty',
      days: {
        monday: [{ service: '', opens: '18:00:00', closes: '02:00:00' }],
      },
    }

    // Tuesday 01:00 in Almaty still belongs to Monday's late opening.
    expect(
      openingStatus(hours, new Date('2026-12-28T20:00:00Z'), 'en'),
    ).toEqual({ open: true, label: 'Open until 02:00' })
    expect(
      openingStatus(hours, new Date('2026-12-28T12:00:00Z'), 'en'),
    ).toEqual({ open: false, label: 'Closed · opens at 18:00' })
  })

  it('shows ALL CAPS names in normal case and asks the waiter for unpriced dishes', () => {
    const [soup] = payload.catalog.items
    const markup = renderToStaticMarkup(
      <MenuRenderer
        locale="en"
        payload={{
          ...payload,
          catalog: {
            ...payload.catalog,
            items: [{ ...soup, name: 'СУП ТОМ ЯМ', price: 0, allergens: 'seafood' }],
          },
        }}
      />,
    )

    expect(markup).toContain('Суп Том Ям')
    expect(markup).toContain('Ask your waiter')
    expect(markup).toContain('title="Seafood"')
  })
})
