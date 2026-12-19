import { z } from 'zod'

const nullableText = z.string().nullable()
const publicMenuTheme = z
  .object({
    name: z.string(),
    value: z.unknown(),
  })
  .nullable()
const translationEntry = z.object({
  name: z.string().optional(),
  description: z.string().optional(),
})
// entity id -> locale -> translated text
const translationMap = z.record(
  z.string(),
  z.record(z.string(), translationEntry),
)

export const publicMenuPayloadSchema = z.object({
  restaurant: z.object({
    name: z.string(),
    slug: z.string(),
    description: nullableText,
    logo: nullableText,
    banner: nullableText,
    phone: nullableText,
    whatsapp: nullableText.optional(),
    website: nullableText.optional(),
    socials: z
      .object({
        instagram: nullableText,
        facebook: nullableText,
        tiktok: nullableText,
        twitter: nullableText,
      })
      .optional(),
    address: z.record(z.string(), z.unknown()),
    currency: nullableText,
    default_locale: nullableText.optional(),
  }),
  layout: z.object({
    title: z.string(),
    version: z.number(),
    nodes: z.record(z.string(), z.unknown()),
    themes: z
      .object({
        font: publicMenuTheme,
        color: publicMenuTheme,
      })
      .optional(),
  }),
  catalog: z.object({
    courses: z.array(
      z.object({
        name: z.string(),
        course: z.string(),
        icon: nullableText,
        cover_image: nullableText,
        sort_order: z.number(),
      }),
    ),
    items: z.array(
      z.object({
        item_code: z.string(),
        name: z.string(),
        description: nullableText,
        image: nullableText,
        allergens: nullableText,
        ingredients: z.array(z.string()),
        price: z.number(),
        course: nullableText,
        featured: z.boolean(),
        variants: z.array(
          z.object({
            item_code: z.string(),
            name: z.string(),
            price: z.number(),
          }),
        ),
      }),
    ),
  }),
  // Malformed translations must not hide the menu; the source text is used.
  translations: z
    .object({
      items: translationMap.optional(),
      courses: translationMap.optional(),
      restaurant: translationMap.optional(),
    })
    .optional()
    .catch(undefined),
  locales: z.array(z.string()).optional().catch(undefined),
})

export type PublicMenuPayload = z.infer<typeof publicMenuPayloadSchema>
