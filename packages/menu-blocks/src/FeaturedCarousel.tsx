import { ChevronLeft, ChevronRight } from 'lucide-react'
import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { t, type MenuLocale } from './i18n'
import type { PublicMenuPayload } from './payload'

type MenuItem = PublicMenuPayload['catalog']['items'][number]

const AUTOPLAY_DELAY_MS = 5000

/** Looping carousel of featured dishes, as in Biztro. */
export function FeaturedCarousel({
  items,
  locale,
  autoPlay,
  priceLabel,
  itemStyle,
  priceStyle,
  onSelect,
}: {
  items: MenuItem[]
  locale: MenuLocale
  autoPlay: boolean
  priceLabel: (price: number) => string
  itemStyle: CSSProperties
  priceStyle: CSSProperties
  /** Absent in the editor, where the carousel stays still. */
  onSelect?: (item: MenuItem, trigger: HTMLButtonElement) => void
}) {
  const track = useRef<HTMLUListElement>(null)
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const count = items.length
  const playing = autoPlay && Boolean(onSelect) && !paused && count > 1

  const show = (next: number) => {
    const target = (next + count) % count
    setIndex(target)
    const element = track.current
    const card = element?.children[target] as HTMLElement | undefined
    if (!element || !card) return
    element.scrollTo?.({
      left: card.offsetLeft - (element.clientWidth - card.clientWidth) / 2,
      behavior: 'smooth',
    })
  }
  const showRef = useRef(show)
  showRef.current = show

  useEffect(() => {
    if (!playing) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const timer = window.setTimeout(() => showRef.current(index + 1), AUTOPLAY_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [index, playing])

  return (
    <div
      className="menu-carousel"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
    >
      <ul ref={track} className="menu-carousel-track">
        {items.map((item) => (
          <li key={item.item_code} className="menu-carousel-card">
            <button
              type="button"
              aria-label={t(locale, 'itemDetails', { name: item.name })}
              onClick={(event) => onSelect?.(item, event.currentTarget)}
            >
              {item.image ? (
                <img src={item.image} alt="" loading="lazy" />
              ) : (
                <span className="item-image-placeholder" aria-hidden />
              )}
              <span className="menu-carousel-caption">
                <span style={{ ...itemStyle, color: undefined }}>{item.name}</span>
                <span style={{ ...priceStyle, color: undefined }}>
                  {priceLabel(item.price)}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {count > 1 && (
        <>
          <button
            type="button"
            className="menu-carousel-arrow is-previous"
            aria-label={t(locale, 'previousSlide')}
            onClick={() => show(index - 1)}
          >
            <ChevronLeft aria-hidden size={18} />
          </button>
          <button
            type="button"
            className="menu-carousel-arrow is-next"
            aria-label={t(locale, 'nextSlide')}
            onClick={() => show(index + 1)}
          >
            <ChevronRight aria-hidden size={18} />
          </button>
          <div className="menu-carousel-dots">
            {items.map((item, position) => (
              <button
                key={item.item_code}
                type="button"
                aria-label={t(locale, 'showSlide', { number: position + 1 })}
                aria-current={position === index}
                onClick={() => show(position)}
              />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
