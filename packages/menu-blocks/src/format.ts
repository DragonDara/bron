import { intlLocale, type MenuLocale } from './i18n'

export function formatPrice(
  price: number,
  currency: string | null,
  locale: MenuLocale,
): string {
  const numberLocale = intlLocale(locale)
  if (currency) {
    try {
      return price.toLocaleString(numberLocale, {
        style: 'currency',
        currency,
        currencyDisplay: 'narrowSymbol',
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      })
    } catch {
      // Not an ISO 4217 code; fall back to the raw label below.
    }
  }
  const formattedPrice = price.toLocaleString(numberLocale, {
    maximumFractionDigits: 2,
  })
  return currency ? `${formattedPrice} ${currency}` : formattedPrice
}
