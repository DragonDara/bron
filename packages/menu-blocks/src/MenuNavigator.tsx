import { useEffect, useRef, useState } from 'react'
import { t, type MenuLocale } from './i18n'

export type NavigationEntry = { href: string; label: string }

/**
 * Section links. For guests the bar stays on top while scrolling, highlights
 * the section in view and then shows the restaurant name, standing in for
 * Biztro's collapsing header.
 */
export function MenuNavigator({
  entries,
  color,
  locale,
  title,
  interactive,
}: {
  entries: NavigationEntry[]
  color: string | undefined
  locale: MenuLocale
  title: string
  interactive: boolean
}) {
  const nav = useRef<HTMLElement>(null)
  const [stuck, setStuck] = useState(false)
  const [active, setActive] = useState<string | null>(null)
  const hrefs = entries.map((entry) => entry.href).join('|')

  useEffect(() => {
    const element = nav.current
    if (!interactive || !element || typeof IntersectionObserver === 'undefined') {
      return
    }

    // `top: -1px` leaves the stuck bar one pixel out of view.
    const bar = new IntersectionObserver(
      ([entry]) => setStuck(entry.intersectionRatio < 1 && entry.boundingClientRect.top < 0),
      { threshold: 1 },
    )
    bar.observe(element)

    const sections = new IntersectionObserver(
      (observed) => {
        const visible = observed.find((entry) => entry.isIntersecting)
        if (visible) setActive(`#${visible.target.id}`)
      },
      { rootMargin: '-64px 0px -70% 0px' },
    )
    for (const href of hrefs.split('|')) {
      const target = document.getElementById(href.slice(1))
      if (target) sections.observe(target)
    }

    return () => {
      bar.disconnect()
      sections.disconnect()
    }
  }, [hrefs, interactive])

  useEffect(() => {
    const list = nav.current?.querySelector<HTMLElement>('.menu-navigator-links')
    const link = list?.querySelector<HTMLElement>('[aria-current="true"]')
    if (!list || !link) return
    list.scrollTo?.({
      left: link.offsetLeft - (list.clientWidth - link.clientWidth) / 2,
      behavior: 'smooth',
    })
  }, [active])

  return (
    <nav
      ref={nav}
      className={stuck ? 'menu-navigator is-stuck' : 'menu-navigator'}
      aria-label={t(locale, 'menuSections')}
      style={{ color }}
    >
      {stuck && <p className="menu-navigator-title">{title}</p>}
      <div className="menu-navigator-links">
        {entries.map((entry, position) => (
          <a
            href={entry.href}
            key={`${entry.href}-${position}`}
            aria-current={active === entry.href}
            onClick={() => setActive(entry.href)}
          >
            {entry.label}
          </a>
        ))}
      </div>
    </nav>
  )
}
