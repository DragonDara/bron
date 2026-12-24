/*
 * Names and descriptions typed in ALL CAPS are shown in normal case, ported
 * from Biztro's menu text helpers.
 */
const MENU_TEXT_LOCALE = 'ru-RU'
const UPPERCASE_TOKENS = new Set(['bbq', 'ipa', 'qr', 'usa', 'wifi', 'xl', 'xxl', 'xxxl'])
const LOWERCASE_TOKENS = new Set([
  'cl', 'cm', 'g', 'gr', 'kg', 'l', 'ml', 'mm', 'oz', 'г', 'гр', 'кг', 'л', 'мл', 'см', 'шт',
])

function isAllCaps(value: string): boolean {
  const letters = value.match(/\p{L}/gu) ?? []
  if (letters.length === 0 || /\p{Ll}/u.test(value)) return false
  const uppercase = value.match(/\p{Lu}/gu) ?? []
  return uppercase.length >= Math.max(1, Math.ceil(letters.length * 0.6))
}

function capitalize(word: string): string {
  const [first = '', ...rest] = word
  return `${first.toLocaleUpperCase(MENU_TEXT_LOCALE)}${rest.join('')}`
}

function labelWord(word: string): string {
  const lower = word.toLocaleLowerCase(MENU_TEXT_LOCALE)
  if (UPPERCASE_TOKENS.has(lower)) return lower.toLocaleUpperCase(MENU_TEXT_LOCALE)
  if (LOWERCASE_TOKENS.has(lower) || /^\d/.test(lower)) return lower
  return capitalize(lower)
}

export function normalizeMenuLabel(value: string): string {
  const text = value.replace(/\s+/g, ' ').trim()
  if (!isAllCaps(text)) return text
  return text
    .split(/(\s+|[-/()&,.:]+)/)
    .map((token) => (/\p{L}/u.test(token) ? labelWord(token) : token))
    .join('')
}

export function normalizeMenuDescription(value: string): string {
  const text = value.replace(/\s+/g, ' ').trim()
  return isAllCaps(text) ? capitalize(text.toLocaleLowerCase(MENU_TEXT_LOCALE)) : text
}
