import { Menu as MenuIcon, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { t, type MenuLocale } from './i18n'

export type NavigationEntry = { href: string; label: string; sectionId?: string }
export type NavigationSection = {
  id: string
  href: string
  title: string
  image: string | undefined
}

/**
 * Section links. For guests the bar stays on top while scrolling and highlights
 * the section in view. Menu sections appear as cover cards that filter the
 * category chips, and a button lists everything on narrow screens.
 */
export function MenuNavigator({
  entries,
  sections,
  color,
  locale,
  title,
  interactive,
  topOffset,
}: {
  entries: NavigationEntry[]
  sections: NavigationSection[]
  color: string | undefined
  locale: MenuLocale
  title: string
  interactive: boolean
  /** Height of the compact header above the sticky bar, if any. */
  topOffset: number
}) {
  const nav = useRef<HTMLElement>(null)
  const [stuck, setStuck] = useState(false)
  const [active, setActive] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [listOpen, setListOpen] = useState(false)
  const hrefs = entries.map((entry) => entry.href).join('|')
  const activeSection = entries.find((entry) => entry.href === active)?.sectionId
  const currentSection = activeSection ?? selected ?? sections[0]?.id
  const chips = sections.length
    ? entries.filter((entry) => !entry.sectionId || entry.sectionId === currentSection)
    : entries

  useEffect(() => {
    const element = nav.current
    if (!interactive || !element || typeof IntersectionObserver === 'undefined') {
      return
    }

    // `top: -1px` leaves the stuck bar one pixel out of view.
    const bar = new IntersectionObserver(
      ([entry]) =>
        setStuck(
          entry.intersectionRatio < 1 && entry.boundingClientRect.top < topOffset + 100,
        ),
      { threshold: 1, rootMargin: `-${topOffset}px 0px 0px 0px` },
    )
    bar.observe(element)

    const targets = new IntersectionObserver(
      (observed) => {
        const visible = observed.find((entry) => entry.isIntersecting)
        if (visible) setActive(`#${visible.target.id}`)
      },
      { rootMargin: `-${96 + topOffset}px 0px -65% 0px` },
    )
    for (const href of hrefs.split('|')) {
      const target = document.getElementById(href.slice(1))
      if (target) targets.observe(target)
    }

    return () => {
      bar.disconnect()
      targets.disconnect()
    }
  }, [hrefs, interactive, topOffset])

  useEffect(() => {
    const list = nav.current?.querySelector<HTMLElement>('.menu-navigator-links')
    const link = list?.querySelector<HTMLElement>('[aria-current="true"]')
    if (!list || !link) return
    list.scrollTo?.({
      left: link.offsetLeft - (list.clientWidth - link.clientWidth) / 2,
      behavior: 'smooth',
    })
  }, [active])

  const choose = (href: string) => {
    setActive(href)
    setListOpen(false)
  }

  return (
    <nav
      ref={nav}
      className={stuck ? 'menu-navigator is-stuck' : 'menu-navigator'}
      aria-label={t(locale, 'menuSections')}
      style={{ color }}
    >
      {stuck && !topOffset && <p className="menu-navigator-title">{title}</p>}
      {sections.length > 0 && (
        <div className="menu-section-cards">
          {sections.map((section) => (
            <a
              key={section.id}
              href={section.href}
              className="menu-section-card"
              aria-current={section.id === currentSection}
              onClick={() => {
                setSelected(section.id)
                setActive(null)
              }}
            >
              {section.image && <img src={section.image} alt="" loading="lazy" />}
              <span>{section.title}</span>
            </a>
          ))}
        </div>
      )}
      <div className="menu-navigator-row">
        {entries.length > 2 && (
          <button
            type="button"
            className="menu-navigator-all"
            aria-expanded={listOpen}
            aria-label={t(locale, 'allSections')}
            onClick={() => setListOpen((open) => !open)}
          >
            {listOpen ? <X aria-hidden size={16} /> : <MenuIcon aria-hidden size={16} />}
          </button>
        )}
        <div className="menu-navigator-links">
          {chips.map((entry, position) => (
            <a
              href={entry.href}
              key={`${entry.href}-${position}`}
              aria-current={active === entry.href}
              onClick={() => choose(entry.href)}
            >
              {entry.label}
            </a>
          ))}
        </div>
      </div>
      {listOpen && (
        <ul className="menu-navigator-list" aria-label={t(locale, 'allSections')}>
          {entries.map((entry, position) => {
            const section = sections.find((item) => item.id === entry.sectionId)
            const startsSection =
              section && entry.sectionId !== entries[position - 1]?.sectionId
            return (
              <li key={`${entry.href}-${position}`}>
                {startsSection && <strong>{section.title}</strong>}
                <a href={entry.href} onClick={() => choose(entry.href)}>
                  {entry.label}
                </a>
              </li>
            )
          })}
        </ul>
      )}
    </nav>
  )
}
