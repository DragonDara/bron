import { describe, expect, it } from 'vitest'
import {
  MENU_LOCALES,
  MENU_MESSAGES,
  resolveMenuLocale,
  t,
} from './i18n'
import { localizePublicMenuPayload } from './localize'
import { publicMenuPayloadSchema, type PublicMenuPayload } from './payload'

describe('menu i18n dictionary', () => {
  it('defines the same non-empty keys for every locale', () => {
    const expectedKeys = Object.keys(MENU_MESSAGES.ru).sort()
    for (const locale of MENU_LOCALES) {
      expect(Object.keys(MENU_MESSAGES[locale]).sort()).toEqual(expectedKeys)
      for (const message of Object.values(MENU_MESSAGES[locale])) {
        expect(message.trim()).not.toBe('')
      }
    }
  })

  it('interpolates parameters', () => {
    expect(t('kk', 'ingredients', { value: 'Ет' })).toBe('Құрамы: Ет')
  })
})

describe('resolveMenuLocale', () => {
  it('prefers a valid stored choice over the browser language', () => {
    expect(
      resolveMenuLocale({ stored: 'kk', browserLanguages: ['en-US'] }),
    ).toBe('kk')
  })

  it('ignores stored values outside the allowlist', () => {
    expect(
      resolveMenuLocale({ stored: 'de', browserLanguages: ['ru-KZ'] }),
    ).toBe('ru')
  })

  it('maps kk and kz browser tags to Kazakh', () => {
    expect(resolveMenuLocale({ browserLanguages: ['kk-KZ'] })).toBe('kk')
    expect(resolveMenuLocale({ browserLanguages: ['kz'] })).toBe('kk')
  })

  it('uses the first supported browser language, else English', () => {
    expect(resolveMenuLocale({ browserLanguages: ['de-DE', 'ru'] })).toBe('ru')
    expect(resolveMenuLocale({ browserLanguages: ['de-DE'] })).toBe('en')
  })

  it('falls back to the restaurant default, then Russian', () => {
    expect(resolveMenuLocale({ restaurantDefault: 'kk' })).toBe('kk')
    expect(resolveMenuLocale({ restaurantDefault: 'xx' })).toBe('ru')
  })
})

describe('localizePublicMenuPayload', () => {
  const payload: PublicMenuPayload = {
    restaurant: {
      name: 'Pilgrim',
      slug: 'pilgrim',
      description: 'Кафе',
      logo: null,
      banner: null,
      phone: null,
      address: {},
      currency: 'KZT',
    },
    layout: { title: 'Main', version: 2, nodes: {} },
    catalog: {
      courses: [
        {
          name: 'COURSE-1',
          course: 'Напитки',
          icon: null,
          cover_image: null,
          sort_order: 0,
        },
      ],
      items: [
        {
          item_code: 'TEA',
          name: 'Чай',
          description: 'Чёрный',
          image: null,
          allergens: null,
          ingredients: [],
          price: 500,
          course: 'COURSE-1',
          featured: false,
          variants: [{ item_code: 'TEA-L', name: 'Большой', price: 700 }],
        },
      ],
    },
    translations: {
      courses: { 'COURSE-1': { kk: { name: 'Сусындар' } } },
      items: {
        TEA: { kk: { name: 'Шай', description: '   ' } },
        'TEA-L': { kk: { name: 'Үлкен' }, en: { name: '' } },
      },
    },
  }

  it('applies translations and keeps source text for blank or missing ones', () => {
    const localized = localizePublicMenuPayload(payload, 'kk')
    const item = localized.catalog.items[0]

    expect(localized.catalog.courses[0].course).toBe('Сусындар')
    expect(item.name).toBe('Шай')
    expect(item.description).toBe('Чёрный')
    expect(item.variants[0].name).toBe('Үлкен')
    expect(localized.restaurant.description).toBe('Кафе')
  })

  it('falls back to source text when the locale has no translation', () => {
    const localized = localizePublicMenuPayload(payload, 'en')

    expect(localized.catalog.courses[0].course).toBe('Напитки')
    expect(localized.catalog.items[0].name).toBe('Чай')
    expect(localized.catalog.items[0].variants[0].name).toBe('Большой')
  })

  it('keeps the menu when the translation payload is malformed', () => {
    const result = publicMenuPayloadSchema.safeParse({
      ...payload,
      translations: { items: 'broken' },
    })

    expect(result.success).toBe(true)
    expect(result.data?.translations).toBeUndefined()
  })
})
