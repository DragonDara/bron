import type { MenuLocale } from './i18n'
import type { PublicMenuPayload } from './payload'

type TranslationMap = NonNullable<
  NonNullable<PublicMenuPayload['translations']>['items']
>

function translated(
  map: TranslationMap | undefined,
  id: string,
  locale: MenuLocale,
  field: 'name' | 'description',
): string | undefined {
  const value = map?.[id]?.[locale]?.[field]
  return typeof value === 'string' && value.trim().length > 0
    ? value
    : undefined
}

/**
 * Applies published content translations for `locale`. Any missing or blank
 * translation keeps the source text, so the result never gains empty labels.
 * The function is idempotent because lookups use stable ids, not text.
 */
export function localizePublicMenuPayload(
  payload: PublicMenuPayload,
  locale: MenuLocale,
): PublicMenuPayload {
  const translations = payload.translations
  if (!translations) return payload

  const { items, courses, restaurant } = translations
  return {
    ...payload,
    restaurant: {
      ...payload.restaurant,
      name:
        translated(restaurant, payload.restaurant.name, locale, 'name') ??
        payload.restaurant.name,
      description:
        translated(restaurant, payload.restaurant.name, locale, 'description') ??
        payload.restaurant.description,
    },
    catalog: {
      courses: payload.catalog.courses.map((course) => ({
        ...course,
        course:
          translated(courses, course.name, locale, 'name') ?? course.course,
      })),
      items: payload.catalog.items.map((item) => ({
        ...item,
        name: translated(items, item.item_code, locale, 'name') ?? item.name,
        description:
          translated(items, item.item_code, locale, 'description') ??
          item.description,
        variants: item.variants.map((variant) => ({
          ...variant,
          name:
            translated(items, variant.item_code, locale, 'name') ??
            variant.name,
        })),
      })),
    },
  }
}
