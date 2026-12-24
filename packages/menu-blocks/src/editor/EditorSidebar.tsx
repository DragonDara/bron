import { Element, useEditor } from '@craftjs/core'
import {
  CheckCircle2,
  GripVertical,
  Heading as HeadingIcon,
  LayoutList,
  LayoutPanelTop,
  Navigation,
  Plus,
  Star,
  Type,
  type LucideIcon,
} from 'lucide-react'
import { type ReactElement, type ReactNode, useCallback, useMemo } from 'react'
import { Button, cn } from '@ury/ui'
import type { PublicMenuPayload } from '../payload'
import {
  CategoryBlock,
  FeaturedBlock,
  HeaderBlock,
  HeadingElement,
  ItemBlock,
  MenuSectionBlock,
  NavigatorBlock,
  TextElement,
} from './blocks'
import { useInsertBlock, usePlacedCatalog } from './editor-hooks'

/** Registers `element` as a Craft drag source when the editor is enabled. */
function useCreateConnector<T extends HTMLElement>(
  element: ReactElement,
): (node: T | null) => void {
  const { connectors } = useEditor()
  return useCallback(
    (node: T | null) => {
      if (node) connectors.create(node, element)
    },
    [connectors, element],
  )
}

export function CatalogPanel({ payload }: { payload: PublicMenuPayload }) {
  const placed = usePlacedCatalog()
  const courses = payload.catalog.courses
  const itemsByCourse = new Map<string, PublicMenuPayload['catalog']['items']>()
  for (const item of payload.catalog.items) {
    if (!item.course) continue
    itemsByCourse.set(item.course, [...(itemsByCourse.get(item.course) ?? []), item])
  }

  return (
    <section aria-label="Categories and products" className="space-y-2">
      <PanelHeading
        title="Categories and products"
        hint="Drag a category onto the menu or press +."
      />
      {courses.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Add menu sections and items before placing catalog blocks.
        </p>
      ) : (
        <ul className="space-y-1.5">
          {courses.map((course) => (
            <li key={course.name}>
              <CatalogCourseCard
                courseName={course.name}
                title={course.course}
                items={itemsByCourse.get(course.name) ?? []}
                placed={placed.courses.has(course.name)}
                placedItems={placed.items}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function CatalogCourseCard({
  courseName,
  title,
  items,
  placed,
  placedItems,
}: {
  courseName: string
  title: string
  items: PublicMenuPayload['catalog']['items']
  placed: boolean
  placedItems: Set<string>
}) {
  const insert = useInsertBlock()
  const { enabled } = useEditor((state) => ({ enabled: state.options.enabled }))
  const element = useMemo(
    () => <CategoryBlock course={courseName} />,
    [courseName],
  )
  const dragRef = useCreateConnector<HTMLDivElement>(element)

  return (
    <div className="rounded-md border border-border bg-background">
      <div className="flex items-center gap-1.5 px-2 py-1.5">
        <div
          ref={dragRef}
          data-testid={`catalog-course-${courseName}`}
          className={cn(
            'flex min-w-0 flex-1 items-center gap-1.5',
            enabled ? 'cursor-grab active:cursor-grabbing' : 'cursor-not-allowed opacity-60',
          )}
        >
          <GripVertical aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          <span className="truncate text-sm font-medium">{title}</span>
          <span className="shrink-0 text-xs text-muted-foreground">{items.length}</span>
          {placed && (
            <CheckCircle2
              aria-label="On the menu"
              className="size-3.5 shrink-0 text-primary"
            />
          )}
        </div>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="size-7 shrink-0"
          disabled={!enabled}
          onClick={() => insert(element)}
        >
          <Plus aria-hidden className="size-4" />
          <span className="sr-only">Add</span>
          <span className="sr-only"> {title}</span>
        </Button>
      </div>
      {items.length > 0 && (
        <details className="border-t border-border px-2 py-1 text-xs">
          <summary className="cursor-pointer select-none text-muted-foreground">
            Products
          </summary>
          <ul className="mt-1 space-y-0.5">
            {items.map((item) => (
              <li key={item.item_code}>
                <CatalogItemRow
                  itemCode={item.item_code}
                  name={item.name}
                  placed={placedItems.has(item.item_code)}
                />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

function CatalogItemRow({
  itemCode,
  name,
  placed,
}: {
  itemCode: string
  name: string
  placed: boolean
}) {
  const insert = useInsertBlock()
  const { enabled } = useEditor((state) => ({ enabled: state.options.enabled }))
  const element = useMemo(() => <ItemBlock item_code={itemCode} />, [itemCode])
  const dragRef = useCreateConnector<HTMLDivElement>(element)

  return (
    <div className="flex items-center gap-1">
      <div
        ref={dragRef}
        className={cn(
          'flex min-w-0 flex-1 items-center gap-1 rounded px-1 py-0.5 hover:bg-muted',
          enabled ? 'cursor-grab' : 'cursor-not-allowed opacity-60',
        )}
      >
        <GripVertical aria-hidden className="size-3 shrink-0 text-muted-foreground" />
        <span className="truncate">{name}</span>
        {placed && (
          <CheckCircle2 aria-label="On the menu" className="size-3 shrink-0 text-primary" />
        )}
      </div>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="size-6 shrink-0"
        disabled={!enabled}
        onClick={() => insert(element)}
      >
        <Plus aria-hidden className="size-3.5" />
        <span className="sr-only">Add</span>
        <span className="sr-only"> {name}</span>
      </Button>
    </div>
  )
}

const ELEMENTS: Array<{
  label: string
  icon: LucideIcon
  create: () => ReactElement
}> = [
  { label: 'Header', icon: LayoutPanelTop, create: () => <HeaderBlock /> },
  { label: 'Navigation', icon: Navigation, create: () => <NavigatorBlock /> },
  { label: 'Menu section', icon: LayoutList, create: () => <Element canvas is={MenuSectionBlock} /> },
  { label: 'Featured', icon: Star, create: () => <FeaturedBlock /> },
  { label: 'Heading', icon: HeadingIcon, create: () => <HeadingElement text="Heading" /> },
  { label: 'Text', icon: Type, create: () => <TextElement text="Text" /> },
]

export function ElementsPanel() {
  return (
    <section aria-label="Elements" className="space-y-2">
      <PanelHeading title="Elements" hint="Drag onto the menu or click to add." />
      <div className="grid grid-cols-2 gap-1.5">
        {ELEMENTS.map((entry) => (
          <ElementTile key={entry.label} {...entry} />
        ))}
      </div>
    </section>
  )
}

function ElementTile({
  label,
  icon: Icon,
  create,
}: {
  label: string
  icon: LucideIcon
  create: () => ReactElement
}) {
  const insert = useInsertBlock()
  const { enabled } = useEditor((state) => ({ enabled: state.options.enabled }))
  const { connectors } = useEditor()
  const ref = useCallback(
    (node: HTMLButtonElement | null) => {
      if (node) connectors.create(node, create())
    },
    [connectors, create],
  )

  return (
    <Button
      ref={ref}
      type="button"
      variant="outline"
      size="sm"
      className="h-auto justify-start gap-2 py-2"
      disabled={!enabled}
      onClick={() => insert(create())}
    >
      <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      {label}
    </Button>
  )
}

export function PanelHeading({
  title,
  hint,
  icon,
}: {
  title: string
  hint?: string
  icon?: ReactNode
}) {
  return (
    <div className="space-y-0.5">
      <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {icon}
        {title}
      </h2>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

