import { SegmentedControl } from '@ury/ui'
import {
  MENU_LOCALE_LABELS,
  t,
  type MenuLocale,
} from '@ury/menu-blocks'

type LanguageSwitcherProps = {
  locale: MenuLocale
  locales: readonly MenuLocale[]
  onChange: (locale: MenuLocale) => void
}

export function LanguageSwitcher({
  locale,
  locales,
  onChange,
}: LanguageSwitcherProps) {
  if (locales.length < 2) return null

  return (
    <SegmentedControl
      className="menu-language"
      aria-label={t(locale, 'languageSwitcher')}
      value={locale}
      options={locales.map((value) => ({
        value,
        label: MENU_LOCALE_LABELS[value],
      }))}
      onChange={onChange}
    />
  )
}
