import { Globe } from 'lucide-react'
import * as React from 'react'
import {
  createContext,
  useContext,
  useCallback,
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
import { AllergenList } from './Allergens'
import { menuPatternUrl, menuPhoto } from './backgrounds'
import { normalizeMenuDescription, normalizeMenuLabel } from './casing'
import { FeaturedCarousel } from './FeaturedCarousel'
import { collectMenuFonts, useMenuFonts } from './fonts'
import { formatPrice } from './format'
import { GuestTopbar, TOPBAR_HEIGHT } from './GuestTopbar'
import { localizePublicMenuPayload } from './localize'
import {
  MenuNavigator,
  type NavigationEntry,
  type NavigationSection,
} from './MenuNavigator'
import { MenuSearchDialog, type SearchEntry } from './MenuSearch'
import type { PublicMenuPayload } from './payload'
import { RestaurantInfoButton, RestaurantInfoDialog } from './RestaurantInfo'
import { SocialIcon } from './SocialIcon'
import './menu.css'
type MenuCourse = PublicMenuPayload['catalog']['courses'][number]
type MenuItem = PublicMenuPayload['catalog']['items'][number]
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
  representedItems: Set<string>
  /** Catalog courses no category block places, appended after the layout (AC-1.7). */
  autoCourses: MenuCourse[]
  /** Style the appended courses borrow from the layout's first category block. */
  autoCourseProps: Record<string, unknown>
  onItemSelect?: (item: MenuItem, trigger: HTMLButtonElement) => void
  onShowInfo?: (trigger: HTMLButtonElement) => void
  /** Space taken by the fixed compact header on the public page. */
  topOffset?: number
  /** Links and section cards of the navigation block. */
  navigation: MenuNavigation
  /** The only section on the page; unset where every section shows (the editor). */
  currentSection?: string
  onSectionChange?: (sectionId: string) => void
}

type MenuNavigation = {
  entries: NavigationEntry[]
  sections: NavigationSection[]
  /** Section of the blocks and appended courses that belong to one. */
  sectionByNode: Map<string, string>
  sectionByCourse: Map<string, string>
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
  const readable = withReadableCasing(
    locale ? localizePublicMenuPayload(sourcePayload, locale) : sourcePayload,
  )
  const representedItems = placedItemCodes(nodes)
  const placedCourses = placedCourseNames(nodes)
  const autoCourseProps = firstCategoryStyle(nodes)
  const quiet = itemsWithoutDescription(
    nodes,
    readable.catalog.items,
    representedItems,
    placedCourses,
    autoCourseProps,
  )
  // Blocks can turn descriptions off; drop them once so cards, details and search agree.
  const payload = quiet.size
    ? {
        ...readable,
        catalog: {
          ...readable.catalog,
          items: readable.catalog.items.map((item) =>
            quiet.has(item.item_code) ? { ...item, description: null } : item,
          ),
        },
      }
    : readable
  const itemsByCode = new Map(
    payload.catalog.items.map((item) => [item.item_code, item]),
  )
  const coursesByName = new Map(
    payload.catalog.courses.map((course) => [course.name, course]),
  )

  const context = {
    locale: locale ?? DEFAULT_MENU_LOCALE,
    payload,
    nodes,
    items: payload.catalog.items,
    itemsByCode,
    coursesByName,
    representedItems,
    autoCourses: payload.catalog.courses.filter(
      (course) =>
        !placedCourses.has(course.name) &&
        payload.catalog.items.some(
          (item) => item.course === course.name && !representedItems.has(item.item_code),
        ),
    ),
    autoCourseProps,
    onItemSelect,
  }
  return { ...context, navigation: menuNavigation(context) }
}

/**
 * Courses that have a category block, hidden ones included: hiding a category
 * in the editor keeps it off the page instead of bringing it back at the end.
 */
function placedCourseNames(nodes: MenuNodeMap): Set<string> {
  const names = new Set<string>()
  for (const value of Object.values(nodes)) {
    const node = asNode(value)
    if (node?.type?.resolvedName !== 'CategoryBlock') continue
    const courseName = resolveCourseName(node.props ?? {})
    if (courseName) names.add(courseName)
  }
  return names
}

/** Items whose block turns the description off (`showDescription: false`). */
function itemsWithoutDescription(
  nodes: MenuNodeMap,
  items: MenuItem[],
  representedItems: Set<string>,
  placedCourses: Set<string>,
  autoCourseProps: Record<string, unknown>,
): Set<string> {
  const codes = new Set<string>()
  const hideCourse = (courseName: string | undefined) => {
    for (const item of items) {
      if (item.course === courseName && !representedItems.has(item.item_code)) {
        codes.add(item.item_code)
      }
    }
  }
  for (const value of Object.values(nodes)) {
    const node = asNode(value)
    const props = node?.props ?? {}
    if (props.showDescription !== false) continue
    if (node?.type?.resolvedName === 'CategoryBlock') hideCourse(resolveCourseName(props))
    if (node?.type?.resolvedName === 'ItemBlock') {
      const itemCode = resolveItemCode(props)
      if (itemCode) codes.add(itemCode)
    }
  }
  if (autoCourseProps.showDescription === false) {
    for (const item of items) {
      if (item.course && !placedCourses.has(item.course)) hideCourse(item.course)
    }
  }
  return codes
}

function firstCategoryStyle(nodes: MenuNodeMap): Record<string, unknown> {
  for (const [, node] of orderedBlocks(nodes)) {
    if (node.type?.resolvedName !== 'CategoryBlock') continue
    return Object.fromEntries(
      Object.entries(node.props ?? {}).filter(([key]) => key !== 'course' && key !== 'data'),
    )
  }
  return {}
}

/** ALL CAPS catalog names are shown in normal case, as in Biztro. */
function withReadableCasing(payload: PublicMenuPayload): PublicMenuPayload {
  return {
    ...payload,
    catalog: {
      courses: payload.catalog.courses.map((course) => ({
        ...course,
        course: normalizeMenuLabel(course.course),
        section: course.section && {
          ...course.section,
          title: normalizeMenuLabel(course.section.title),
        },
      })),
      items: payload.catalog.items.map((item) => ({
        ...item,
        name: normalizeMenuLabel(item.name),
        description: item.description
          ? normalizeMenuDescription(item.description)
          : item.description,
        variants: item.variants.map((variant) => ({
          ...variant,
          name: normalizeMenuLabel(variant.name),
        })),
      })),
    },
  }
}

/** Items with their own block are left out of their category block. */
function placedItemCodes(nodes: MenuNodeMap): Set<string> {
  const codes = new Set<string>()
  for (const value of Object.values(nodes)) {
    const node = asNode(value)
    if (node?.type?.resolvedName !== 'ItemBlock') continue
    const itemCode = resolveItemCode(node.props ?? {})
    if (itemCode) codes.add(itemCode)
  }
  return codes
}

function rootChildIds(nodes: MenuNodeMap): string[] {
  const root = asNode(nodes.ROOT)
  if (root?.type?.resolvedName === 'ContainerBlock') return childIds(root)
  if (root) return ['ROOT']
  return Object.entries(nodes)
    .filter(([, value]) => asNode(value) && !hasParent(value))
    .map(([id]) => id)
}

/** Visible blocks in page order; hidden blocks drop their whole subtree. */
function orderedBlocks(nodes: MenuNodeMap): Array<[string, MenuNode]> {
  const result: Array<[string, MenuNode]> = []
  const seen = new Set<string>(['ROOT'])
  const visit = (id: string) => {
    const node = asNode(nodes[id])
    if (!node || node.hidden) return
    result.push([id, node])
    for (const child of childIds(node)) {
      if (seen.has(child)) continue
      seen.add(child)
      visit(child)
    }
  }
  for (const id of rootChildIds(nodes)) visit(id)
  return result
}

/** Catalog items a guest can see with this layout. */
export function menuItemCodes(
  nodes: MenuNodeMap,
  items: MenuItem[],
): Set<string> {
  const placed = placedItemCodes(nodes)
  const placedCourses = placedCourseNames(nodes)
  const codes = new Set<string>()
  // Courses the layout does not place are appended to the page, so search finds them.
  for (const item of items) {
    if (item.course && !placedCourses.has(item.course) && !placed.has(item.item_code)) {
      codes.add(item.item_code)
    }
  }
  for (const [, node] of orderedBlocks(nodes)) {
    const props = node.props ?? {}
    const name = node.type?.resolvedName
    if (name === 'CategoryBlock') {
      const course = resolveCourseName(props)
      for (const item of items) {
        if (item.course === course && !placed.has(item.item_code)) {
          codes.add(item.item_code)
        }
      }
    } else if (name === 'ItemBlock') {
      const itemCode = resolveItemCode(props)
      if (itemCode) codes.add(itemCode)
    } else if (name === 'FeaturedBlock') {
      const referenced = stringList(props.item_codes)
      for (const item of items) {
        if (
          referenced.length
            ? referenced.includes(item.item_code)
            : item.featured
        ) {
          codes.add(item.item_code)
        }
      }
    }
  }
  return codes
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
  locale,
  guest,
}: {
  payload: PublicMenuPayload
  /** Guest locale for UI labels, number formatting, and content translations. */
  locale?: MenuLocale
  /** Adds the public page chrome: compact header, search, language and footer. */
  guest?: {
    locales: readonly MenuLocale[]
    onLocaleChange: (locale: MenuLocale) => void
  }
}) {
  const nodes = sourcePayload.layout.nodes
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null)
  const [infoOpen, setInfoOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [selectedSection, setSelectedSection] = useState<string | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const searchTriggerRef = useRef<HTMLButtonElement | null>(null)
  const closeButtonRef = useRef<HTMLButtonElement | null>(null)
  const wasDialogOpen = useRef(false)
  const closeDetails = () => setSelectedItem(null)
  const closeInfo = useCallback(() => {
    setInfoOpen(false)
    triggerRef.current?.focus()
  }, [])
  const closeSearch = useCallback(() => {
    setSearchOpen(false)
    searchTriggerRef.current?.focus()
  }, [])
  const baseContext = buildRenderContext(sourcePayload, nodes, locale, (item, trigger) => {
    triggerRef.current = trigger
    setSelectedItem(item)
  })
  const { sections } = baseContext.navigation
  const addsNavigation = sections.length > 0 && !hasNavigator(nodes)
  const context: RenderContextValue = {
    ...baseContext,
    // Without the cards guests could not leave the first section, so show them all.
    currentSection:
      addsNavigation || hasVisibleNavigator(nodes)
        ? (sections.find((section) => section.id === selectedSection) ?? sections[0])?.id
        : undefined,
    onSectionChange: setSelectedSection,
    onShowInfo: (trigger) => {
      triggerRef.current = trigger
      setInfoOpen(true)
    },
    topOffset: guest ? TOPBAR_HEIGHT : 0,
  }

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

  const { payload } = context
  useMenuFonts(collectMenuFonts(payload.layout.themes?.font?.value, nodes))
  const root = asNode(nodes.ROOT)
  const isContainerRoot = root?.type?.resolvedName === 'ContainerBlock'
  const rootChildren = rootChildIds(nodes)
  const hasHeader = rootChildren.some((nodeId) => {
    const node = asNode(nodes[nodeId])
    return node?.type?.resolvedName === 'HeaderBlock' && !node.hidden
  })
  const navigationIndex = addsNavigation
    ? rootChildren
        .map((nodeId) => asNode(nodes[nodeId])?.type?.resolvedName)
        .lastIndexOf('HeaderBlock') + 1
    : rootChildren.length
  const renderRootNode = (nodeId: string) => (
    <RenderNode
      key={nodeId}
      nodeId={nodeId}
      path={isContainerRoot ? new Set(['ROOT']) : new Set()}
    />
  )
  const rootProps = root?.props ?? {}
  const themeStyles = publicMenuThemeStyles(payload.layout.themes)
  const pageStyle = {
    ...themeStyles,
    // The sticky navigation needs an opaque page color behind it.
    '--menu-page-background': safeColor(rootProps.backgroundColor),
    '--menu-topbar-offset': guest ? `${TOPBAR_HEIGHT}px` : undefined,
  } as MenuThemeStyle

  const searchEntries = (): SearchEntry[] => {
    const onMenu = menuItemCodes(nodes, payload.catalog.items)
    const sourceNames = new Map(
      sourcePayload.catalog.items.map((item) => [item.item_code, item.name]),
    )
    return payload.catalog.items
      .filter((item) => onMenu.has(item.item_code))
      .map((item) => ({
        item,
        course: context.coursesByName.get(item.course ?? '')?.course ?? '',
        sourceName: sourceNames.get(item.item_code) ?? '',
      }))
  }

  return (
    <RenderContext.Provider value={context}>
      {guest && (
        <div style={pageStyle}>
          <GuestTopbar
            restaurant={payload.restaurant}
            locale={context.locale}
            locales={guest.locales}
            onLocaleChange={guest.onLocaleChange}
            onSearch={(trigger) => {
              searchTriggerRef.current = trigger
              setSearchOpen(true)
            }}
          />
        </div>
      )}
      <section
        className="menu-content"
        lang={locale}
        aria-label={t(context.locale, 'restaurantMenu')}
        style={pageStyle}
      >
        <div
          className={
            guest && !hasHeader ? 'menu-layout has-topbar-spacer' : 'menu-layout'
          }
          style={
            isContainerRoot
              ? menuContainerStyle(rootProps)
              : undefined
          }
        >
          {isContainerRoot && <MenuBackdrop props={rootProps} />}
          {rootChildren.slice(0, navigationIndex).map(renderRootNode)}
          {addsNavigation && <MenuBlockContent name="NavigatorBlock" props={{}} />}
          {rootChildren.slice(navigationIndex).map(renderRootNode)}
          <MenuAutoSections />
          {guest && (
            <MenuFooter updatedAt={payload.layout.updated_at} locale={context.locale} />
          )}
        </div>
      </section>
      {/* Dialogs sit outside the size-contained section but keep its theme. */}
      {(searchOpen || selectedItem || infoOpen) && (
        <div style={themeStyles}>
          {searchOpen && (
            <MenuSearchDialog
              entries={searchEntries()}
              currency={payload.restaurant.currency}
              locale={context.locale}
              covered={selectedItem !== null}
              onSelect={(item, trigger) => {
                triggerRef.current = trigger
                setSelectedItem(item)
              }}
              onClose={closeSearch}
            />
          )}
          {selectedItem && (
            <ItemDetailsDialog
              item={selectedItem}
              locale={context.locale}
              currency={payload.restaurant.currency}
              closeButtonRef={closeButtonRef}
              onClose={closeDetails}
            />
          )}
          {infoOpen && (
            <RestaurantInfoDialog
              restaurant={payload.restaurant}
              locale={context.locale}
              onClose={closeInfo}
            />
          )}
        </div>
      )}
    </RenderContext.Provider>
  )
}

function MenuFooter({
  updatedAt,
  locale,
}: {
  updatedAt: string | undefined
  locale: MenuLocale
}) {
  const [year, month, day] = (updatedAt ?? '').split('-').map(Number)
  const date =
    year && month && day
      ? new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: 'long' }).format(
          new Date(year, month - 1, day),
        )
      : null

  return (
    <footer className="menu-footer">
      {date && <span>{t(locale, 'updatedOn', { date })}</span>}
      <span>{t(locale, 'poweredBy')}</span>
    </footer>
  )
}

function RenderNode({ nodeId, path }: { nodeId: string; path: Set<string> }) {
  const context = useContext(RenderContext)
  if (!context || path.has(nodeId)) return null

  const node = asNode(context.nodes[nodeId])
  if (!node || node.hidden) return null
  if (inOtherSection(context, context.navigation.sectionByNode.get(nodeId))) return null

  const nextPath = new Set(path)
  nextPath.add(nodeId)
  const props = node.props ?? {}
  const children = childIds(node).map((childId) => (
    <RenderNode key={childId} nodeId={childId} path={nextPath} />
  ))

  if (node.type?.resolvedName === 'MenuSectionBlock') {
    return (
      <div className="menu-section" id={sectionAnchor(nodeId)}>
        {children}
      </div>
    )
  }
  if (node.type?.resolvedName === 'ContainerBlock') {
    return (
      <div className="menu-block-container" style={menuContainerStyle(props)}>
        <MenuBackdrop props={props} />
        {children}
      </div>
    )
  }
  return (
    <MenuBlockContent
      name={node.type?.resolvedName}
      props={props}
      nodeId={nodeId}
    >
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
  nodeId,
  children = null,
  empty = null,
  renderText,
}: {
  name: string | undefined
  props: Record<string, unknown>
  nodeId?: string
  children?: ReactNode
  empty?: ReactNode
  /** Lets the editor make heading and text content editable in place. */
  renderText?: (text: string) => ReactNode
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
          <FeaturedCarousel
            items={items}
            locale={context.locale}
            autoPlay={props.autoPlay !== false}
            priceLabel={(price) =>
              priceLabel(price, context.payload.restaurant.currency, context.locale)
            }
            itemStyle={{
              fontFamily: safeFontFamily(props.itemFontFamily) ?? 'var(--menu-font-display, inherit)',
              fontWeight: safeFontWeight(props.itemFontWeight),
            }}
            priceStyle={{
              fontFamily: safeFontFamily(props.priceFontFamily) ?? 'var(--menu-font-text, inherit)',
              fontWeight: safeFontWeight(props.priceFontWeight),
            }}
            onSelect={context.onItemSelect}
          />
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
      const { entries, sections } = context.navigation
      return entries.length > 0 ? (
        <MenuNavigator
          entries={entries}
          sections={sections}
          color={safeColor(props.color)}
          locale={context.locale}
          title={context.payload.restaurant.name}
          interactive={Boolean(context.onItemSelect)}
          topOffset={context.topOffset ?? 0}
          currentSection={context.currentSection ?? sections[0]?.id}
          onSectionChange={context.onSectionChange}
        />
      ) : (
        empty
      )
    }
    case 'HeadingElement':
    case 'Heading': {
      return (
        <h2
          id={nodeId ? headingAnchor(nodeId) : undefined}
          className="menu-custom-heading"
          style={{
            ...textStyle(props),
            color: safeColor(props.color) ?? 'var(--menu-color-accent, inherit)',
            fontFamily:
              safeFontFamily(props.fontFamily) ??
              'var(--menu-font-display, inherit)',
          }}
        >
          {renderText ? renderText(textValue(props.text)) : textValue(props.text)}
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
          {renderText ? renderText(textValue(props.text)) : textValue(props.text)}
        </p>
      )
    }
    default:
      return children ? (
        <div className="menu-unknown-block">{children}</div>
      ) : null
  }
}

/** Courses on the menu that the published layout does not place yet (AC-1.7). */
function MenuAutoSections() {
  const context = useContext(RenderContext)
  if (!context) return null
  const courses = context.autoCourses.filter(
    (course) =>
      !inOtherSection(context, context.navigation.sectionByCourse.get(course.name)),
  )
  return (
    <>
      {courses.map((course) => (
        <CategorySection
          key={course.name}
          course={course}
          items={context.items.filter(
            (item) =>
              item.course === course.name &&
              !context.representedItems.has(item.item_code),
          )}
          props={context.autoCourseProps}
        />
      ))}
    </>
  )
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

  const headingBackground = safeColor(props.categoryHeadingBgColor)
  const headingShape = headingBackground
    ? headingShapeValue(props.categoryHeadingShape)
    : undefined
  const headingStyle = {
    color: safeColor(props.categoryColor) ?? 'var(--menu-color-accent, inherit)',
    fontSize: safeFontSize(props.categoryFontSize),
    fontWeight: safeFontWeight(props.categoryFontWeight),
    fontFamily:
      safeFontFamily(props.categoryFontFamily) ??
      'var(--menu-font-display, inherit)',
    textAlign: safeTextAlign(props.categoryTextAlign),
    textTransform: safeTextTransform(props.categoryTextTransform),
    lineHeight: 1.8,
    '--heading-bg-color': headingShape ? headingBackground : undefined,
  } as CSSProperties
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
      <h2
        className={
          headingShape
            ? `heading-shape heading-shape-${headingShape}`
            : undefined
        }
        style={headingStyle}
      >
        {course.course}
      </h2>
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
      'var(--menu-font-display, inherit)',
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
    <article
      className={
        props.backgroundMode === 'custom'
          ? 'menu-item menu-item-custom'
          : 'menu-item'
      }
    >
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
          <p className="item-description" style={descriptionStyle}>
            {item.description}
          </p>
        )}
        {item.allergens && (
          <AllergenList value={item.allergens} locale={locale} />
        )}
        {item.ingredients.length > 0 && (
          <p className="item-detail">
            {t(locale, 'ingredients', { value: item.ingredients.join(', ') })}
          </p>
        )}
        <p className="item-price" style={priceStyle}>
          {priceLabel(item.price, currency, locale)}
        </p>
        {item.variants.length > 0 && (
          <ul className="item-variants">
            {item.variants.map((variant) => (
              <li key={variant.item_code}>
                <span>{variant.name}</span>
                <span style={priceStyle}>
                  {priceLabel(variant.price, currency, locale)}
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
          <AllergenList value={item.allergens} locale={locale} labelled />
        )}
        {item.ingredients.length > 0 && (
          <p className="item-detail">
            {t(locale, 'ingredients', { value: item.ingredients.join(', ') })}
          </p>
        )}
        <p className="item-price">
          {priceLabel(item.price, currency, locale)}
        </p>
        {item.variants.length > 0 && (
          <ul className="item-variants">
            {item.variants.map((variant) => (
              <li key={variant.item_code}>
                <span>{variant.name}</span>
                <span>{priceLabel(variant.price, currency, locale)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

/** Unpriced dishes are sold at the price the waiter names. */
function priceLabel(
  price: number,
  currency: string | null,
  locale: MenuLocale,
): string {
  return price > 0 ? formatPrice(price, currency, locale) : t(locale, 'askWaiter')
}

function RestaurantHeader({
  restaurant,
  props = {},
}: {
  restaurant: PublicMenuPayload['restaurant']
  props?: Record<string, unknown>
}) {
  const context = useContext(RenderContext)
  const locale = context?.locale ?? DEFAULT_MENU_LOCALE
  const showAll = Object.keys(props).length === 0
  const showBanner = showAll || props.showBanner === true
  const showLogo = showAll || props.showLogo === true
  const showAddress = showAll || props.showAddress === true
  const showSocialMedia = showAll || props.showSocialMedia === true
  const color =
    safeColor(props.accentColor ?? props.color) ??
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
      {showLogo &&
        (restaurant.logo ? (
          <img
            className="restaurant-logo"
            src={restaurant.logo}
            alt=""
            width="96"
            height="96"
          />
        ) : (
          <span className="restaurant-logo restaurant-logo-initials" aria-hidden>
            {initials(restaurant.name)}
          </span>
        ))}
      <div className="restaurant-heading">
        <h1>{restaurant.name}</h1>
        {restaurant.description && <p>{restaurant.description}</p>}
      </div>
      {showAddress && (
        <RestaurantInfoButton
          restaurant={restaurant}
          locale={locale}
          onOpen={context?.onShowInfo}
        />
      )}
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
            <a
              href={website}
              target="_blank"
              rel="noreferrer"
              aria-label={t(locale, 'website')}
            >
              <Globe aria-hidden size={28} />
            </a>
          )}
        </nav>
      )}
    </header>
  )
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('')
}

/** Whether a block or course is left out because guests are viewing another section. */
function inOtherSection(
  context: RenderContextValue,
  sectionId: string | undefined,
): boolean {
  return (
    context.currentSection !== undefined &&
    sectionId !== undefined &&
    sectionId !== context.currentSection &&
    // Sections without links have no card to open them, so they always show.
    context.navigation.sections.some((section) => section.id === sectionId)
  )
}

function hasNavigator(nodes: MenuNodeMap): boolean {
  return Object.values(nodes).some(
    (value) => asNode(value)?.type?.resolvedName === 'NavigatorBlock',
  )
}

function hasVisibleNavigator(nodes: MenuNodeMap): boolean {
  return orderedBlocks(nodes).some(
    ([, node]) => node.type?.resolvedName === 'NavigatorBlock',
  )
}

/**
 * Category and heading links, in the order guests scroll past them. Section
 * blocks placed in the layout group them; without any, the URY item groups do.
 */
function menuNavigation(
  context: Omit<RenderContextValue, 'navigation'>,
): MenuNavigation {
  const blocks = orderedBlocks(context.nodes)
  const placed = blocks.some(([, node]) => node.type?.resolvedName === 'MenuSectionBlock')
  const entries: NavigationEntry[] = []
  const sections: NavigationSection[] = []
  const sectionByNode = new Map<string, string>()
  const sectionByCourse = new Map<string, string>()
  // Sections with the same title share one card, so a split section stays one.
  const sectionByTitle = new Map<string, string>()
  // Headings above a category or dish, and text under them, go with it.
  let headings: Array<{ nodeId: string; entry?: NavigationEntry }> = []
  const assignCatalogSection = (nodeId: string, sectionId: string | undefined) => {
    if (sectionId && !placed) {
      for (const heading of headings) {
        sectionByNode.set(heading.nodeId, sectionId)
        if (heading.entry) heading.entry.sectionId = sectionId
      }
      sectionByNode.set(nodeId, sectionId)
    }
    headings = []
  }

  const visibleItems = (course: MenuCourse) =>
    context.items.filter(
      (item) =>
        item.course === course.name && !context.representedItems.has(item.item_code),
    )
  const catalogSection = (course: MenuCourse | undefined): string | undefined => {
    if (placed || !course?.section) return undefined
    const { name, title, image } = course.section
    const id = `group-${name}`
    const cover =
      safeBackgroundImage(image) ??
      safeBackgroundImage(course.cover_image) ??
      visibleItems(course)
        .map((item) => safeBackgroundImage(item.image))
        .find(Boolean)
    const section = sections.find((candidate) => candidate.id === id)
    if (!section) {
      sections.push({ id, href: `#${courseAnchor(course.name)}`, title, image: cover })
    } else {
      section.image ??= cover
    }
    return id
  }

  for (const [nodeId, node] of blocks) {
    const name = node.type?.resolvedName
    const props = node.props ?? {}
    if (name === 'MenuSectionBlock') {
      const title = textValue(props.title)
      const sectionId = sectionByTitle.get(title.trim()) ?? nodeId
      sectionByNode.set(nodeId, sectionId)
      for (const child of childIds(node)) sectionByNode.set(child, sectionId)
      if (sectionId !== nodeId) continue
      if (title.trim()) sectionByTitle.set(title.trim(), nodeId)
      sections.push({
        id: nodeId,
        href: `#${sectionAnchor(nodeId)}`,
        title,
        image: safeBackgroundImage(props.coverImage),
      })
      continue
    }
    if (name === 'HeadingElement' || name === 'Heading') {
      const label = textValue(props.text).trim()
      const entry = label
        ? { href: `#${headingAnchor(nodeId)}`, label, sectionId: sectionByNode.get(nodeId) }
        : undefined
      if (entry) entries.push(entry)
      headings.push({ nodeId, entry })
      continue
    }
    if (name === 'ItemBlock') {
      const item = context.itemsByCode.get(resolveItemCode(props) ?? '')
      const course = context.coursesByName.get(item?.course ?? '')
      // Dishes placed on their own follow their category without adding a card.
      assignCatalogSection(
        nodeId,
        course?.section ? `group-${course.section.name}` : undefined,
      )
      continue
    }
    if ((name === 'TextElement' || name === 'Text') && headings.length > 0) {
      headings.push({ nodeId })
      continue
    }
    if (name !== 'CategoryBlock') {
      headings = []
      continue
    }
    const course = context.coursesByName.get(resolveCourseName(props) ?? '')
    if (!course || visibleItems(course).length === 0) continue
    const sectionId = sectionByNode.get(nodeId) ?? catalogSection(course)
    assignCatalogSection(nodeId, sectionId)
    entries.push({ href: `#${courseAnchor(course.name)}`, label: course.course, sectionId })
  }
  for (const course of context.autoCourses) {
    const sectionId = catalogSection(course)
    if (sectionId) sectionByCourse.set(course.name, sectionId)
    entries.push({ href: `#${courseAnchor(course.name)}`, label: course.course, sectionId })
  }

  const linked = sections.filter((section) =>
    entries.some((entry) => entry.sectionId === section.id),
  )
  return {
    entries,
    // One item group for the whole menu needs no card.
    sections: placed || linked.length > 1 ? linked : [],
    sectionByNode,
    sectionByCourse,
  }
}

export function menuContainerStyle(
  props: Record<string, unknown>,
): CSSProperties {
  const pattern = menuPatternUrl(props.backgroundImage)
  return {
    color: safeColor(props.color),
    backgroundColor: safeColor(props.backgroundColor),
    backgroundImage: pattern ? `url(${JSON.stringify(pattern)})` : undefined,
  }
}

/** An uploaded page photo stays behind the menu while the guest scrolls. */
export function MenuBackdrop({ props }: { props: Record<string, unknown> }) {
  const context = useContext(RenderContext)
  const photo = menuPhoto(props.backgroundImage)
  const image = photo?.url ?? safeBackgroundImage(props.backgroundImage)
  if (!image) return null

  const themeColors = asRecord(context?.payload.layout.themes?.color?.value)
  const surface = safeColor(props.backgroundColor ?? themeColors?.surfaceColor)

  return (
    <div className="menu-backdrop" aria-hidden="true">
      <div
        className={
          isDarkColor(surface)
            ? 'menu-backdrop-image menu-backdrop-dark'
            : 'menu-backdrop-image menu-backdrop-light'
        }
        style={{
          backgroundImage: `url(${JSON.stringify(image)})`,
          backgroundPosition: photo?.position,
        }}
      />
    </div>
  )
}

function isDarkColor(color: string | undefined): boolean {
  if (!color) return false
  let channels: number[]
  if (color.startsWith('#')) {
    const hex = color.slice(1)
    const full = hex.length < 6 ? hex.replace(/./g, '$&$&') : hex
    channels = [0, 2, 4].map((start) => parseInt(full.slice(start, start + 2), 16))
  } else {
    channels = (color.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number)
  }
  if (channels.length < 3) return color === 'black'
  const [red, green, blue] = channels
  return red * 0.299 + green * 0.587 + blue * 0.114 < 128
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

/** The color behind the menu column, for hosts that paint the page around it. */
export function menuPageColor(
  layout: PublicMenuPayload['layout'],
): string | undefined {
  const root = asNode(layout.nodes.ROOT)
  const colorTheme = asRecord(layout.themes?.color?.value)
  return safeColor(root?.props?.backgroundColor) ?? safeColor(colorTheme?.surfaceColor)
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
  if (typeof value !== 'string' || !/^[\w\s,'"-]{1,100}$/.test(value)) {
    return undefined
  }
  if (!/^[\w -]+$/.test(value)) return value
  // CSS rejects unquoted family names with words like "3" (Source Sans 3).
  const family = /(^| )\d/.test(value) ? `"${value}"` : value
  // Many theme fonts have no Cyrillic; keep those glyphs out of the browser serif.
  return `${family}, Inter, sans-serif`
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

function headingAnchor(nodeId: string): string {
  return `menu-heading-${encodeURIComponent(nodeId)}`
}

function sectionAnchor(nodeId: string): string {
  return `menu-section-${encodeURIComponent(nodeId)}`
}

export const HEADING_SHAPES = [
  'rectangle',
  'rounded',
  'pill',
  'slanted',
  'parallelogram',
  'chevron',
  'tab',
  'scooped',
  'ribbon',
]

function headingShapeValue(value: unknown): string | undefined {
  return typeof value === 'string' && HEADING_SHAPES.includes(value)
    ? value
    : undefined
}
