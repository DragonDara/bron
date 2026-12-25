import { Fish, Flame, Leaf, Milk, Nut, Shell, Wheat, type LucideIcon } from 'lucide-react'
import { t, type MenuLocale, type MenuMessageKey } from './i18n'

const ALLERGENS: Record<string, { label: MenuMessageKey; icon: LucideIcon; color: string }> = {
  seafood: { label: 'allergenSeafood', icon: Shell, color: '#3b82f6' },
  peanut: { label: 'allergenPeanut', icon: Nut, color: '#f59e0b' },
  lactose: { label: 'allergenLactose', icon: Milk, color: '#eab308' },
  nut: { label: 'allergenNut', icon: Nut, color: '#b45309' },
  gluten: { label: 'allergenGluten', icon: Wheat, color: '#f97316' },
  fish: { label: 'allergenFish', icon: Fish, color: '#0ea5e9' },
  vegetarian: { label: 'allergenVegetarian', icon: Leaf, color: '#22c55e' },
  spicy: { label: 'allergenSpicy', icon: Flame, color: '#ef4444' },
}

/** Biztro's allergen keys become badges; free text is shown as written. */
export function AllergenList({
  value,
  locale,
  labelled = false,
}: {
  value: string
  locale: MenuLocale
  labelled?: boolean
}) {
  const keys = value
    .split(/[,;]/)
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean)

  if (!keys.every((key) => key in ALLERGENS)) {
    return <p className="item-detail">{t(locale, 'allergens', { value })}</p>
  }

  return (
    <ul className="item-allergens" aria-label={t(locale, 'allergens', { value: '' }).replace(/:\s*$/, '')}>
      {keys.map((key) => {
        const { label, icon: Icon, color } = ALLERGENS[key]
        const name = t(locale, label)
        return (
          <li key={key} style={{ color }} title={name}>
            <Icon aria-hidden size={14} />
            <span className={labelled ? undefined : 'menu-visually-hidden'}>{name}</span>
          </li>
        )
      })}
    </ul>
  )
}
