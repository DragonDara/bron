/** Typography choices offered by the block settings (same as Biztro). */
export const FONT_SIZE_OPTIONS = [12, 14, 16, 18, 20, 24, 30, 36]

export const FONT_WEIGHT_OPTIONS = [
  { value: 300, label: 'Light' },
  { value: 400, label: 'Regular' },
  { value: 500, label: 'Medium' },
  { value: 700, label: 'Bold' },
]

const ITEM_STYLE_PROPS = [
  'itemFontSize',
  'itemFontWeight',
  'itemTextTransform',
  'priceFontSize',
  'priceFontWeight',
  'showImage',
  'showDescription',
]

const TEXT_STYLE_PROPS = ['fontSize', 'fontWeight', 'textAlign']

/** Settings that "apply to all" copies to the other blocks of the same kind. */
export const SHARED_STYLE_PROPS: Record<string, string[]> = {
  CategoryBlock: [
    'categoryFontSize',
    'categoryFontWeight',
    'categoryTextAlign',
    'categoryTextTransform',
    'categoryHeadingBgColor',
    'categoryHeadingShape',
    ...ITEM_STYLE_PROPS,
  ],
  ItemBlock: ['backgroundMode', ...ITEM_STYLE_PROPS],
  HeadingElement: TEXT_STYLE_PROPS,
  TextElement: TEXT_STYLE_PROPS,
}

/** Props that identify a block's content, so copying a style never moves them. */
const CONTENT_PROPS = new Set([
  'course',
  'item_code',
  'item_codes',
  'text',
  'explicitSections',
])

export function styleProps(
  props: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(props)
      .filter(([key]) => !CONTENT_PROPS.has(key))
      .map(([key, value]) => [key, JSON.parse(JSON.stringify(value)) as unknown]),
  )
}
