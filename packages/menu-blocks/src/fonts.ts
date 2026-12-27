import { useEffect } from 'react'

const FONT_PROP_NAMES = [
  'fontFamily',
  'categoryFontFamily',
  'itemFontFamily',
  'priceFontFamily',
  'descriptionFontFamily',
]

// Inter ships with the apps; generic families are provided by the browser.
const BUILT_IN_FONTS = new Set([
  'inter',
  'inherit',
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'system-ui',
])

function primaryFamily(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const family = value.split(',')[0].trim().replace(/^['"]|['"]$/g, '')
  if (!/^[A-Za-z0-9][A-Za-z0-9 -]{0,79}$/.test(family)) return undefined
  return BUILT_IN_FONTS.has(family.toLowerCase()) ? undefined : family
}

/** Web font families a menu needs for its font theme and block overrides. */
export function collectMenuFonts(
  fontTheme: unknown,
  nodes: Record<string, unknown>,
): string[] {
  const families = new Set<string>()
  const add = (value: unknown) => {
    const family = primaryFamily(value)
    if (family) families.add(family)
  }

  if (isRecord(fontTheme)) {
    add(fontTheme.fontDisplay)
    add(fontTheme.fontText)
  }
  for (const node of Object.values(nodes)) {
    if (!isRecord(node) || !isRecord(node.props)) continue
    for (const name of FONT_PROP_NAMES) add(node.props[name])
  }
  return [...families].sort()
}

export function googleFontUrl(family: string): string {
  const name = encodeURIComponent(family).replace(/%20/g, '+')
  return `https://fonts.googleapis.com/css2?family=${name}:wght@300;400;500;700&display=swap`
}

/**
 * Loads each family from Google Fonts once. One stylesheet per family keeps an
 * unknown custom name from blocking the others; text falls back meanwhile.
 */
export function useMenuFonts(families: string[]): void {
  const key = families.join('|')

  useEffect(() => {
    if (!key) return
    for (const family of key.split('|')) {
      const href = googleFontUrl(family)
      const loaded = Array.from(
        document.head.querySelectorAll('link[data-menu-font]'),
      ).some((link) => link.getAttribute('data-menu-font') === family)
      if (loaded) continue

      const link = document.createElement('link')
      link.rel = 'stylesheet'
      link.href = href
      link.setAttribute('data-menu-font', family)
      document.head.appendChild(link)
    }
  }, [key])
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
