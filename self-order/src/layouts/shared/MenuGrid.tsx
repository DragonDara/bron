import { useEffect, useState } from 'react'
import { pollWhileVisible } from '@ury/core/poll'
import type { MenuItem } from '../../lib/api'
import { getAvailabilityMessage, getItemAvailability, ItemAvailability } from '../../lib/availability'
import { useMenuAvailabilityChannel } from '../../lib/realtime'
import ProductCard from './ProductCard'

const POLL_INTERVAL_MS = 45_000

/** Lookups made in one tick are sent as a single batch request by the loader. */
async function fetchAvailability(
  itemCodes: string[],
  branch: string,
  company: string,
  skipCache: boolean,
): Promise<Record<string, ItemAvailability>> {
  const entries = await Promise.all(
    itemCodes.map((item_code) =>
      getItemAvailability({ item_code, branch, company }, { skipCache })
        .then((result) => [item_code, result] as const)
        // Display-only lookup: a failed check must never block the menu.
        .catch(() => null),
    ),
  )
  return Object.fromEntries(entries.filter((entry) => entry !== null))
}

/** One batch load, realtime subscription and fallback poll for the whole grid. */
function useGridAvailability(menu: MenuItem[], branch?: string, company?: string) {
  const [availability, setAvailability] = useState<Record<string, ItemAvailability>>({})
  const itemsKey = JSON.stringify(menu.map((item) => item.item).sort())

  const refresh = async (itemCodes: string[]) => {
    if (!branch || !company || itemCodes.length === 0) return
    const updates = await fetchAvailability(itemCodes, branch, company, true)
    setAvailability((prev) => ({ ...prev, ...updates }))
  }

  useEffect(() => {
    const itemCodes = JSON.parse(itemsKey) as string[]
    if (!branch || !company || itemCodes.length === 0) return
    let cancelled = false
    // Merged, not replaced: category/search filtering changes the item set.
    fetchAvailability(itemCodes, branch, company, false).then((next) => {
      if (!cancelled) setAvailability((prev) => ({ ...prev, ...next }))
    })
    const stopPolling = pollWhileVisible(async () => {
      const updates = await fetchAvailability(itemCodes, branch, company, true)
      if (!cancelled) setAvailability((prev) => ({ ...prev, ...updates }))
    }, POLL_INTERVAL_MS)
    return () => {
      cancelled = true
      stopPolling()
    }
  }, [itemsKey, branch, company])

  useMenuAvailabilityChannel(branch, (payload) => {
    const affected = new Set(payload.affected_items ?? [])
    void refresh(menu.map((item) => item.item).filter((code) => affected.has(code)))
  })

  return branch && company ? availability : {}
}

type Cart = Record<string, { item: MenuItem; qty: number }>

interface MenuGridProps {
  menu: MenuItem[]
  cart: Cart
  showImage: boolean
  /** Called when a card is tapped and it is available. Callers decide
   * whether that means "add directly to cart" or "open product detail" —
   * see each layout's handleProductClick/handleProductTap. */
  onItemClick: (item: MenuItem) => void
  /** Tailwind grid classes (columns/gap) — differs between Tablet and Kiosk. */
  gridClassName: string
  /** Tailwind classes for each card — controls touch-target size. */
  cardClassName: string
  imageClassName?: string
  /** Branch (restaurant) for the V3-44 availability lookup; omit to skip the check entirely. */
  branch?: string
  /** Company for the V3-44 availability lookup (from OrderingContext.company);
   * when unset, availability is not checked and every item renders as normal. */
  company?: string
}

/**
 * Category-free scrollable grid of menu items, shared between TabletLayout
 * and LandscapeKioskLayout. Renders each item via the shared `ProductCard`
 * (same visual language as the rest of the #288 UI overhaul) and dims and
 * disables out-of-stock items (V3-44 material/production-plan stock gating)
 * before ProductCard ever sees the click.
 */
function MenuGrid({
  menu,
  cart,
  showImage,
  onItemClick,
  gridClassName,
  cardClassName,
  imageClassName,
  branch,
  company,
}: MenuGridProps) {
  const availability = useGridAvailability(menu, branch, company)

  return (
    <div className={gridClassName}>
      {menu.map((item) => (
        <MenuGridCard
          key={item.item}
          item={item}
          cartQty={cart[item.item]?.qty ?? 0}
          showImage={showImage}
          onClick={onItemClick}
          cardClassName={cardClassName}
          imageClassName={imageClassName}
          availability={availability[item.item]}
        />
      ))}
    </div>
  )
}

interface MenuGridCardProps {
  item: MenuItem
  cartQty: number
  showImage: boolean
  onClick: (item: MenuItem) => void
  cardClassName: string
  imageClassName?: string
  availability?: ItemAvailability
}

function MenuGridCard({ item, cartQty, showImage, onClick, cardClassName, imageClassName, availability }: MenuGridCardProps) {
  const isUnavailable =
    !!availability &&
    (!availability.sellable || (availability.available_qty != null && availability.available_qty <= 0))
  const unavailableMessage = isUnavailable ? getAvailabilityMessage(availability?.reason_code) : null

  return (
    <ProductCard
      item={item}
      cartQty={cartQty}
      showImage={showImage}
      onClick={() => onClick(item)}
      cardClassName={cardClassName}
      imageClassName={imageClassName}
      disabled={isUnavailable}
      unavailableMessage={unavailableMessage}
    />
  )
}

export default MenuGrid
