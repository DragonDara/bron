import * as React from 'react'
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import {
  DEFAULT_MENU_LOCALE,
  intlLocale,
  t,
  type MenuLocale,
} from './i18n'
import { localizePublicMenuPayload } from './localize'
import type { PublicMenuPayload } from './payload'
import { SocialIcon } from './SocialIcon'
import './menu.css'
type MenuCourse = PublicMenuPayload['catalog']['courses'][number]
type MenuItem = PublicMenuPayload['catalog']['items'][number]
const OPENING_WEEKDAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const
type MenuNode = {
  type?: { resolvedName?: string }
  props?: Record<string, unknown>
  nodes?: unknown
  hidden?: boolean
}
type MenuNodeMap = Record<string, unknown>
type MenuThemeStyle = CSSProperties & {
  [key: `--menu-${string}`]: string | undefined
}

type RenderContextValue = {
  locale: MenuLocale
  payload: PublicMenuPayload
  nodes: MenuNodeMap
  items: MenuItem[]
  itemsByCode: Map<string, MenuItem>
  coursesByName: Map<string, MenuCourse>
  representedCourses: Set<string>
  representedItems: Set<string>
  hasHeader: boolean
  onItemSelect?: (item: MenuItem, trigger: HTMLButtonElement) => void
}

const RenderContext = createContext<RenderContextValue | null>(null)

const SOCIAL_LABELS: Record<string, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  tiktok: 'TikTok',
  twitter: 'X',
  whatsapp: 'WhatsApp',
}

function buildRenderContext(
  sourcePayload: PublicMenuPayload,
  nodes: MenuNodeMap,
  locale: MenuLocale | undefined,
  onItemSelect?: (item: MenuItem, trigger: HTMLButtonElement) => void,
): RenderContextValue {
  // Without an explicit locale (the editor canvas) the source text is shown.
  const payload = locale
    ? localizePublicMenuPayload(sourcePayload, locale)
    : sourcePayload
  const itemsByCode = new Map(
    payload.catalog.items.map((item) => [item.item_code, item]),
  )
  const coursesByName = new Map(
    payload.catalog.courses.map((course) => [course.name, course]),
  )
  const representedCourses = new Set<string>()
  const representedItems = new Set<string>()
  let hasHeader = false

  for (const value of Object.values(nodes)) {
    const node = asNode(value)
    if (!node) continue

    const name = node.type?.resolvedName
    const props = node.props ?? {}

    if (name === 'HeaderBlock') hasHeader = true
    if (name === 'CategoryBlock') {
      const courseName = resolveCourseName(props)
      if (courseName && coursesByName.has(courseName)) {
        representedCourses.add(courseName)
      }
    }
    if (name === 'ItemBlock') {
      const itemCode = resolveItemCode(props)
      if (itemCode) representedItems.add(itemCode)
    }
  }

  return {
    locale: locale ?? DEFAULT_MENU_LOCALE,
    payload,
    nodes,
    items: payload.catalog.items,
    itemsByCode,
    coursesByName,
    representedCourses,
    representedItems,
    hasHeader,
    onItemSelect,
  }
}

/**
 * Provides the live-catalog render context for `MenuBlockContent`, so the
 * editor canvas renders blocks exactly as the guest renderer does.
 */
export function MenuRenderProvider({
  payload,
  nodes,
  locale,
  children,
}: {
  payload: PublicMenuPayload
  nodes: MenuNodeMap
  locale?: MenuLocale
  children?: ReactNode
}) {
  return (
    <RenderContext.Provider value={buildRenderContext(payload, nodes, locale)}>
      {children}
    </RenderContext.Provider>
  )
}

export function MenuRenderer({
  payload: sourcePayload,
  toolbar,
  locale,
}: {
  payload: PublicMenuPayload
  toolbar?: ReactNode
  /** Guest locale for UI labels, number formatting, and content translations. */
  locale?: MenuLocale
}) {
  const nodes = sourcePayload.layout.nodes
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const closeButtonRef = useRef<HTMLButtonElement | null>(null)
  const wasDialogOpen = useRef(false)
  const closeDetails = () => setSelectedItem(null)
  const context = buildRenderContext(
    sourcePayload,
    nodes,
    locale,
    (item, trigger) => {
      triggerRef.current = trigger
      setSelectedItem(item)
    },
  )

  useEffect(() => {
    if (selectedItem) {
      wasDialogOpen.current = true
      closeButtonRef.current?.focus()
      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          closeDetails()
        } else if (event.key === 'Tab') {
          event.preventDefault()
          closeButtonRef.current?.focus()
        }
      }
      document.addEventListener('keydown', handleKeyDown)
      return () => document.removeEventListener('keydown', handleKeyDown)
    }

    if (wasDialogOpen.current) {
      triggerRef.current?.focus()
      wasDialogOpen.current = false
    }
  }, [selectedItem])

  const { hasHeader, payload } = context
  const root = asNode(nodes.ROOT)
  const isContainerRoot = root?.type?.resolvedName === 'ContainerBlock'
  const rootChildren = isContainerRoot
    ? childIds(root)
    : root
      ? ['ROOT']
      : Object.entries(nodes)
          .filter(([, value]) => {
            const node = asNode(value)
            return node && !hasParent(value)
          })
          .map(([id]) => id)
  const headerNodeId = rootChildren.find(
    (nodeId) =>
      asNode(nodes[nodeId])?.type?.resolvedName === 'HeaderBlock',
  )
  const rootProps = root?.props ?? {}

  return (
    <RenderContext.Provider value={context}>
      <section
        className="menu-content"
        lang={locale}
        aria-label={t(context.locale, 'restaurantMenu')}
        style={publicMenuThemeStyles(payload.layout.themes)}
      >
        {!hasHeader && (
          <>
            <RestaurantHeader restaurant={payload.restaurant} />
            {toolbar}
          </>
        )}
        <div
          className="menu-layout"
          style={
            isContainerRoot
              ? menuContainerStyle(rootProps)
              : undefined
          }
        >
          {rootChildren.map((nodeId) => (
            <React.Fragment key={nodeId}>
              <RenderNode
                nodeId={nodeId}
                path={isContainerRoot ? new Set(['ROOT']) : new Set()}
              />
              {nodeId === headerNodeId && toolbar}
            </React.Fragment>
          ))}
          {hasHeader && !headerNodeId && toolbar}
          <MenuAutoSections />
        </div>
      </section>
      {selectedItem && (
        <ItemDetailsDialog
          item={selectedItem}
          locale={context.locale}
          currency={payload.restaurant.currency}
          closeButtonRef={closeButtonRef}
          onClose={closeDetails}
        />
      )}
    </RenderContext.Provider>
  )
}

/** Renders the restaurant header when the layout has no Header block. */
export function MenuImplicitHeader() {
  const context = useContext(RenderContext)
  if (!context || context.hasHeader) return null
  return <RestaurantHeader restaurant={context.payload.restaurant} />
}

/**
 * Appends live courses and ungrouped items that no layout block references,
 * so stale layouts never hide current menu items.
 */
export function MenuAutoSections() {
  const context = useContext(RenderContext)
  if (!context) return null
  const { payload, coursesByName, representedCourses, representedItems } =
    context

  const fallbackCourses = payload.catalog.courses.filter(
    (course) => !representedCourses.has(course.name),
  )
  const ungroupedItems = payload.catalog.items.filter(
    (item) =>
      (!item.course || !coursesByName.has(item.course)) &&
      !representedItems.has(item.item_code),
  )

  return (
    <>
      {fallbackCourses.map((course) => (
        <CategorySection
          key={course.name}
          course={course}
          items={payload.catalog.items.filter(
            (item) =>
              item.course === course.name &&
              !representedItems.has(item.item_code),
          )}
          props={{}}
        />
      ))}
      {ungroupedItems.length > 0 && (
        <section className="menu-course">
          <h2>{t(context.locale, 'otherSection')}</h2>
          <div className="menu-items">
            {ungroupedItems.map((item) => (
              <MenuItemCard item={item} key={item.item_code} />
            ))}
          </div>
        </section>
      )}
    </>
  )
}

function RenderNode({ nodeId, path }: { nodeId: string; path: Set<string> }) {
  const context = useContext(RenderContext)
  if (!context || path.has(nodeId)) return null

  const node = asNode(context.nodes[nodeId])
  if (!node || node.hidden) return null

  const nextPath = new Set(path)
  nextPath.add(nodeId)
  const props = node.props ?? {}
  const children = childIds(node).map((childId) => (
    <RenderNode key={childId} nodeId={childId} path={nextPath} />
  ))

  if (node.type?.resolvedName === 'ContainerBlock') {
    return (
      <div className="menu-block-container" style={menuContainerStyle(props)}>
        {children}
      </div>
    )
  }
  return (
    <MenuBlockContent name={node.type?.resolvedName} props={props}>
      {children.length > 0 ? children : null}
    </MenuBlockContent>
  )
}

/**
 * Renders one leaf block against the live catalog. `children` is the
 * fallback for unresolved references; `empty` replaces blocks that resolve
 * but have no visible content (the editor uses it to keep them selectable).
 */
export function MenuBlockContent({
  name,
  props,
  children = null,
  empty = null,
}: {
  name: string | undefined
  props: Record<string, unknown>
  children?: ReactNode
  empty?: ReactNode
}) {
  const context = useContext(RenderContext)
  if (!context) return null

  switch (name) {
    case 'HeaderBlock':
      return <RestaurantHeader restaurant={context.payload.restaurant} props={props} />
    case 'CategoryBlock': {
      const courseName = resolveCourseName(props)
      const course = courseName
        ? context.coursesByName.get(courseName)
        : undefined
      if (!course) return children

      const items = context.items.filter(
        (item) =>
          item.course === course.name &&
          !context.representedItems.has(item.item_code),
      )
      if (items.length === 0) return empty
      return <CategorySection course={course} items={items} props={props} />
    }
    case 'FeaturedBlock': {
      const referencedCodes = stringList(props.item_codes)
      const items = referencedCodes.length
        ? referencedCodes
            .map((code) => context.itemsByCode.get(code))
            .filter((item): item is MenuItem => Boolean(item))
        : context.items.filter((item) => item.featured)
      return items.length > 0 ? (
        <section
          className="menu-course menu-featured"
          aria-label={t(context.locale, 'featured')}
        >
          <div className="menu-items">
            {items.map((item) => (
              <MenuItemCard
                item={item}
                key={item.item_code}
                props={props}
              />
            ))}
          </div>
        </section>
      ) : (
        empty
      )
    }
    case 'ItemBlock': {
      const itemCode = resolveItemCode(props)
      const item = itemCode ? context.itemsByCode.get(itemCode) : undefined
      return item ? <MenuItemCard item={item} props={props} /> : children
    }
    case 'NavigatorBlock': {
      const hasVisibleCourses = context.payload.catalog.courses.some((course) =>
        context.items.some((item) => item.course === course.name),
      )
      return hasVisibleCourses ? (
        <CourseNavigator courses={context.payload.catalog.courses} />
      ) : (
        empty
      )
    }
    case 'HeadingElement':
    case 'Heading': {
      return (
        <h2
          className="menu-custom-heading"
          style={{
            ...textStyle(props),
            color: safeColor(props.color) ?? 'var(--menu-color-accent, inherit)',
            fontFamily:
              safeFontFamily(props.fontFamily) ??
              'var(--menu-font-display, inherit)',
          }}
        >
          {textValue(props.text)}
        </h2>
      )
    }
    case 'TextElement':
    case 'Text': {
      return (
        <p
          className="menu-custom-text"
          style={{
            ...textStyle(props),
            fontFamily:
              safeFontFamily(props.fontFamily) ??
              'var(--menu-font-text, inherit)',
          }}
        >
          {textValue(props.text)}
        </p>
      )
    }
    default:
      return children ? (
        <div className="menu-unknown-block">{children}</div>
      ) : null
  }
}

function CategorySection({
  course,
  items,
  props,
}: {
  course: MenuCourse
  items: MenuItem[]
  props: Record<string, unknown>
}) {
  if (items.length === 0) return null

  const headingStyle: CSSProperties = {
    color: safeColor(props.categoryColor) ?? 'var(--menu-color-accent, inherit)',
    fontSize: safeFontSize(props.categoryFontSize),
    fontWeight: safeFontWeight(props.categoryFontWeight),
    fontFamily:
      safeFontFamily(props.categoryFontFamily) ??
      'var(--menu-font-display, inherit)',
    textAlign: safeTextAlign(props.categoryTextAlign),
    textTransform: safeTextTransform(props.categoryTextTransform),
    backgroundColor: safeColor(props.categoryHeadingBgColor),
  }
  const itemProps = {
    showImage: props.showImage !== false,
    itemColor: props.itemColor,
    itemFontSize: props.itemFontSize,
    itemFontWeight: props.itemFontWeight,
    itemFontFamily: props.itemFontFamily,
    itemTextTransform: props.itemTextTransform,
    priceColor: props.priceColor,
    priceFontSize: props.priceFontSize,
    priceFontWeight: props.priceFontWeight,
    priceFontFamily: props.priceFontFamily,
    descriptionColor: props.descriptionColor,
    descriptionFontFamily: props.descriptionFontFamily,
  }

  return (
    <section
      id={courseAnchor(course.name)}
      className={
        props.backgroundMode === 'custom'
          ? 'menu-course menu-course-custom p-2 bg-black/50 backdrop-blur-md'
          : 'menu-course'
      }
    >
      {course.cover_image && props.showImage !== false && (
        <img
          className="course-cover"
          src={course.cover_image}
          alt=""
          width="1200"
          height="360"
          loading="lazy"
        />
      )}
      <h2 style={headingStyle}>{course.course}</h2>
      <div className="menu-items">
        {items.map((item) => (
          <MenuItemCard item={item} props={itemProps} key={item.item_code} />
        ))}
      </div>
    </section>
  )
}

function MenuItemCard({
  item,
  props = {},
}: {
  item: MenuItem
  props?: Record<string, unknown>
}) {
  const context = useContext(RenderContext)
  const currency = context?.payload.restaurant.currency ?? null
  const locale = context?.locale ?? DEFAULT_MENU_LOCALE
  const showImage = props.showImage !== false
  const itemStyle: CSSProperties = {
    color: safeColor(props.itemColor) ?? 'var(--menu-color-text, inherit)',
    fontSize: safeFontSize(props.itemFontSize),
    fontWeight: safeFontWeight(props.itemFontWeight),
    fontFamily:
      safeFontFamily(props.itemFontFamily) ??
      'var(--menu-font-text, inherit)',
    textTransform: safeTextTransform(props.itemTextTransform),
  }
  const descriptionStyle: CSSProperties = {
    color:
      safeColor(props.descriptionColor) ?? 'var(--menu-color-muted, inherit)',
    fontFamily:
      safeFontFamily(props.descriptionFontFamily) ??
      'var(--menu-font-text, inherit)',
  }
  const priceStyle: CSSProperties = {
    color: safeColor(props.priceColor) ?? 'var(--menu-color-text, inherit)',
    fontSize: safeFontSize(props.priceFontSize),
    fontWeight: safeFontWeight(props.priceFontWeight),
    fontFamily:
      safeFontFamily(props.priceFontFamily) ??
      'var(--menu-font-text, inherit)',
  }

  return (
    <article className="menu-item">
      {showImage &&
        (item.image ? (
          <img
            className="item-image"
            src={item.image}
            alt=""
            width="144"
            height="144"
            loading="lazy"
          />
        ) : (
          <div className="item-image item-image-placeholder" aria-hidden="true" />
        ))}
      <div className="item-content">
        <div className="item-title-row">
          <h3 style={itemStyle}>
            {context?.onItemSelect ? (
              <button
                type="button"
                className="item-title-button"
                aria-label={t(locale, 'itemDetails', { name: item.name })}
                aria-haspopup="dialog"
                onClick={(event) =>
                  context.onItemSelect?.(item, event.currentTarget)
                }
              >
                {item.name}
              </button>
            ) : (
              item.name
            )}
          </h3>
          {item.featured && (
            <span className="item-featured">{t(locale, 'featured')}</span>
          )}
        </div>
        {item.description && (
          <p style={descriptionStyle}>{item.description}</p>
        )}
        {item.allergens && (
          <p className="item-detail">
            {t(locale, 'allergens', { value: item.allergens })}
          </p>
        )}
        {item.ingredients.length > 0 && (
          <p className="item-detail">
            {t(locale, 'ingredients', { value: item.ingredients.join(', ') })}
          </p>
        )}
        <p className="item-price" style={priceStyle}>
          {formatPrice(item.price, currency, locale)}
        </p>
        {item.variants.length > 0 && (
          <ul className="item-variants">
            {item.variants.map((variant) => (
              <li key={variant.item_code}>
                <span>{variant.name}</span>
                <span style={priceStyle}>
                  {formatPrice(variant.price, currency, locale)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  )
}

function ItemDetailsDialog({
  item,
  locale,
  currency,
  closeButtonRef,
  onClose,
}: {
  item: MenuItem
  locale: MenuLocale
  currency: string | null
  closeButtonRef: React.RefObject<HTMLButtonElement | null>
  onClose: () => void
}) {
  return (
    <div
      className="menu-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className="menu-item-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="menu-item-dialog-title"
        onKeyDown={(event) => {
          if (event.key === 'Tab') {
            event.preventDefault()
            closeButtonRef.current?.focus()
          }
        }}
      >
        <button
          ref={closeButtonRef}
          className="menu-dialog-close"
          type="button"
          aria-label={t(locale, 'closeDetails')}
          onClick={onClose}
        >
          ×
        </button>
        {item.image && (
          <img
            className="menu-dialog-image"
            src={item.image}
            alt=""
            width="720"
            height="480"
          />
        )}
        <h2 id="menu-item-dialog-title">{item.name}</h2>
        {item.description && <p>{item.description}</p>}
        {item.allergens && (
          <p className="item-detail">
            {t(locale, 'allergens', { value: item.allergens })}
          </p>
        )}
        {item.ingredients.length > 0 && (
          <p className="item-detail">
            {t(locale, 'ingredients', { value: item.ingredients.join(', ') })}
          </p>
        )}
        <p className="item-price">
          {formatPrice(item.price, currency, locale)}
        </p>
        {item.variants.length > 0 && (
          <ul className="item-variants">
            {item.variants.map((variant) => (
              <li key={variant.item_code}>
                <span>{variant.name}</span>
                <span>{formatPrice(variant.price, currency, locale)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function RestaurantHeader({
  restaurant,
  props = {},
}: {
  restaurant: PublicMenuPayload['restaurant']
  props?: Record<string, unknown>
}) {
  const locale = useContext(RenderContext)?.locale ?? DEFAULT_MENU_LOCALE
  const showAll = Object.keys(props).length === 0
  const showBanner = showAll || props.showBanner === true
  const showLogo = showAll || props.showLogo === true
  const showAddress = showAll || props.showAddress === true
  const showSocialMedia = showAll || props.showSocialMedia === true
  const color =
    safeColor(props.color ?? props.accentColor) ??
    'var(--menu-color-brand, inherit)'
  const backgroundColor =
    safeColor(props.backgroundColor) ?? 'var(--menu-color-surface, transparent)'
  const whatsappDigits = restaurant.whatsapp?.replace(/\D/g, '')
  const socialLinks = [
    ...Object.entries(restaurant.socials ?? {}).map(([key, value]) => ({
      key,
      label: SOCIAL_LABELS[key] ?? key,
      href: safeExternalUrl(value),
    })),
    {
      key: 'whatsapp',
      label: SOCIAL_LABELS.whatsapp,
      href: whatsappDigits ? `https://wa.me/${whatsappDigits}` : undefined,
    },
  ]
    .filter(
      (link): link is { key: string; label: string; href: string } =>
        Boolean(link.href),
    )
  const website = safeExternalUrl(restaurant.website)

  return (
    <header
      className="restaurant-header"
      style={{
        color,
        backgroundColor,
        fontFamily:
          safeFontFamily(props.fontFamily) ??
          'var(--menu-font-display, inherit)',
      }}
    >
      {showBanner && restaurant.banner && (
        <div className="restaurant-hero">
          <img
            className="restaurant-banner"
            src={restaurant.banner}
            alt=""
            width="1440"
            height="480"
          />
        </div>
      )}
      {showLogo && restaurant.logo && (
        <img
          className="restaurant-logo"
          src={restaurant.logo}
          alt=""
          width="96"
          height="96"
        />
      )}
      <div className="restaurant-heading">
        <h1>{restaurant.name}</h1>
        {restaurant.description && <p>{restaurant.description}</p>}
      </div>
      {showAddress && (
        <RestaurantContact
          phone={restaurant.phone}
          address={restaurant.address}
        />
      )}
      <RestaurantInformation restaurant={restaurant} />
      {showSocialMedia && (socialLinks.length > 0 || website) && (
        <nav
          className="restaurant-socials"
          aria-label={t(locale, 'socialLinks')}
        >
          {socialLinks.map((link) => (
            <a
              href={link.href}
              target="_blank"
              rel="noreferrer"
              key={link.key}
              aria-label={link.label}
            >
              <SocialIcon name={link.key} />
            </a>
          ))}
          {website && (
            <a href={website} target="_blank" rel="noreferrer">
              {t(locale, 'website')}
            </a>
          )}
        </nav>
      )}
    </header>
  )
}

function RestaurantInformation({
  restaurant,
}: {
  restaurant: PublicMenuPayload['restaurant']
}) {
  const locale = useContext(RenderContext)?.locale ?? DEFAULT_MENU_LOCALE
  const activeServices = [
    restaurant.services?.dine_in ? t(locale, 'dineIn') : null,
    restaurant.services?.takeout ? t(locale, 'takeout') : null,
    restaurant.services?.delivery ? t(locale, 'delivery') : null,
  ].filter((service): service is string => service !== null)
  const hasDelivery = restaurant.services?.delivery === true
  const openingDays = restaurant.opening_hours?.days
  const visibleDays = openingDays
    ? OPENING_WEEKDAYS.filter((day) => (openingDays[day]?.length ?? 0) > 0)
    : []

  if (
    activeServices.length === 0 &&
    visibleDays.length === 0
  ) {
    return null
  }

  return (
    <div className="restaurant-information">
      {activeServices.length > 0 && (
        <section aria-label={t(locale, 'services')}>
          <h2>{t(locale, 'services')}</h2>
          <ul className="restaurant-services">
            {activeServices.map((service) => (
              <li key={service}>{service}</li>
            ))}
          </ul>
          {hasDelivery && restaurant.delivery_fee !== undefined && (
            <p>
              {t(locale, 'deliveryFee', {
                value: formatPrice(
                  restaurant.delivery_fee,
                  restaurant.currency,
                  locale,
                ),
              })}
            </p>
          )}
        </section>
      )}
      {visibleDays.length > 0 && openingDays && (
        <section aria-label={t(locale, 'openingHours')}>
          <h2>{t(locale, 'openingHours')}</h2>
          <ul className="restaurant-opening-hours">
            {visibleDays.map((day) => (
              <li key={day}>
                <span>{t(locale, day)}</span>
                <span>
                  {openingDays[day]
                    .map(
                      ({ service, opens, closes }) =>
                        `${service ? `${service}: ` : ''}${formatTime(opens)}–${formatTime(closes)}`,
                    )
                    .join(', ')}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function RestaurantContact({
  phone,
  address,
}: {
  phone: string | null
  address: Record<string, unknown>
}) {
  const addressText = [
    address.address_line1,
    address.address_line2,
    address.city,
    address.state,
    address.country,
    address.pincode,
  ]
    .filter((value): value is string => typeof value === 'string' && value.length > 0)
    .join(', ')

  if (!phone && !addressText) return null

  const phoneHref = phone?.replace(/[^\d+*#;]/g, '')
  return (
    <address className="restaurant-contact">
      {addressText && (
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressText)}`}
          target="_blank"
          rel="noreferrer"
        >
          {addressText}
        </a>
      )}
      {phone && phoneHref && <a href={`tel:${phoneHref}`}>{phone}</a>}
    </address>
  )
}

function CourseNavigator({ courses }: { courses: MenuCourse[] }) {
  const context = useContext(RenderContext)
  if (!context) return null

  const visibleCourses = courses.filter((course) =>
    context.items.some((item) => item.course === course.name),
  )
  if (visibleCourses.length === 0) return null

  return (
    <nav
      className="menu-navigator"
      aria-label={t(context.locale, 'menuSections')}
    >
      {visibleCourses.map((course) => (
        <a href={`#${courseAnchor(course.name)}`} key={course.name}>
          {course.course}
        </a>
      ))}
    </nav>
  )
}

export function menuContainerStyle(
  props: Record<string, unknown>,
): CSSProperties {
  const backgroundColor = safeColor(props.backgroundColor)
  const backgroundImage = safeBackgroundImage(props.backgroundImage)
  return {
    color: safeColor(props.color),
    backgroundColor,
    backgroundImage: backgroundImage
      ? `url(${JSON.stringify(backgroundImage)})`
      : undefined,
    backgroundSize: backgroundImage ? 'cover' : undefined,
    backgroundPosition: 'center',
  }
}

function textStyle(props: Record<string, unknown>): CSSProperties {
  return {
    color: safeColor(props.color),
    fontSize: safeFontSize(props.fontSize),
    fontWeight: safeFontWeight(props.fontWeight),
    fontFamily: safeFontFamily(props.fontFamily),
    textAlign: safeTextAlign(props.textAlign),
    margin: '0.5rem 1rem',
  }
}

function formatTime(value: string): string {
  const [hours, minutes] = value.split(':')
  return hours && minutes ? `${hours}:${minutes}` : value
}

function asNode(value: unknown): MenuNode | undefined {
  if (!isRecord(value)) return undefined
  const node: MenuNode = {}
  if (isRecord(value.type) && typeof value.type.resolvedName === 'string') {
    node.type = { resolvedName: value.type.resolvedName }
  }
  if (isRecord(value.props)) node.props = value.props
  if (Array.isArray(value.nodes)) node.nodes = value.nodes
  if (value.hidden === true) node.hidden = true
  return node
}

function childIds(node: MenuNode): string[] {
  return Array.isArray(node.nodes)
    ? node.nodes.filter((value): value is string => typeof value === 'string')
    : []
}

function resolveCourseName(props: Record<string, unknown>): string | undefined {
  const value = props.course
  if (typeof value === 'string') return value
  if (isRecord(value)) {
    for (const key of ['name', 'course', 'id']) {
      if (typeof value[key] === 'string') return value[key]
    }
  }
  if (isRecord(props.data)) {
    for (const key of ['course', 'name', 'id']) {
      if (typeof props.data[key] === 'string') return props.data[key]
    }
  }
  return undefined
}

function resolveItemCode(props: Record<string, unknown>): string | undefined {
  if (typeof props.item_code === 'string') return props.item_code
  if (isRecord(props.item) && typeof props.item.item_code === 'string') {
    return props.item.item_code
  }
  return undefined
}

function stringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : []
}

function hasParent(value: unknown): boolean {
  return isRecord(value) && value.parent !== undefined && value.parent !== null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function publicMenuThemeStyles(
  themes: PublicMenuPayload['layout']['themes'],
): MenuThemeStyle {
  const fontTheme = asRecord(themes?.font?.value) ?? {}
  const colorTheme = asRecord(themes?.color?.value) ?? {}
  return {
    '--menu-font-display': safeFontFamily(fontTheme.fontDisplay),
    '--menu-font-text': safeFontFamily(fontTheme.fontText),
    '--menu-color-surface': safeColor(colorTheme.surfaceColor),
    '--menu-color-brand': safeColor(colorTheme.brandColor),
    '--menu-color-accent': safeColor(colorTheme.accentColor),
    '--menu-color-text': safeColor(colorTheme.textColor),
    '--menu-color-muted': safeColor(colorTheme.mutedColor),
    fontFamily: 'var(--menu-font-text, inherit)',
    color: 'var(--menu-color-text, inherit)',
    backgroundColor: 'var(--menu-color-surface, transparent)',
  }
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return isRecord(value) ? value : undefined
}

function textValue(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function safeColor(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const normalized = value.trim()
    if (
      /^(#[\da-f]{3,4}|#[\da-f]{6}|#[\da-f]{8})$/i.test(normalized) ||
      /^rgba?\(\s*[\d.%\s,]+\)$/i.test(normalized) ||
      ['transparent', 'black', 'white'].includes(normalized.toLowerCase())
    ) {
      return normalized
    }
    return undefined
  }
  if (!isRecord(value)) return undefined
  const red = value.r
  const green = value.g
  const blue = value.b
  if (
    typeof red !== 'number' ||
    !Number.isFinite(red) ||
    typeof green !== 'number' ||
    !Number.isFinite(green) ||
    typeof blue !== 'number' ||
    !Number.isFinite(blue)
  ) {
    return undefined
  }
  const alpha =
    typeof value.a === 'number' && Number.isFinite(value.a)
      ? Math.min(1, Math.max(0, value.a))
      : 1
  return `rgba(${clampChannel(red)}, ${clampChannel(green)}, ${clampChannel(blue)}, ${alpha})`
}

function clampChannel(value: number): number {
  return Math.min(255, Math.max(0, Math.round(value)))
}

function safeFontSize(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(72, Math.max(8, value))
    : undefined
}

function safeFontWeight(value: unknown): string | number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.min(900, Math.max(100, value))
  }
  return typeof value === 'string' && /^(normal|bold|[1-9]00)$/.test(value)
    ? value
    : undefined
}

function safeFontFamily(value: unknown): string | undefined {
  return typeof value === 'string' && /^[\w\s,'"-]{1,100}$/.test(value)
    ? value
    : undefined
}

function safeTextAlign(
  value: unknown,
): CSSProperties['textAlign'] | undefined {
  return value === 'left' || value === 'center' || value === 'right'
    ? value
    : undefined
}

function safeTextTransform(
  value: unknown,
): CSSProperties['textTransform'] | undefined {
  return value === 'uppercase' ||
    value === 'lowercase' ||
    value === 'capitalize'
    ? value
    : undefined
}

function safeBackgroundImage(value: unknown): string | undefined {
  if (typeof value !== 'string' || value === 'none') return undefined
  if (value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')) {
    return value
  }
  return safeExternalUrl(value)
}

function safeExternalUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
      ? url.toString()
      : undefined
  } catch {
    return undefined
  }
}

function courseAnchor(courseName: string): string {
  return `menu-course-${encodeURIComponent(courseName)}`
}

function formatPrice(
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
