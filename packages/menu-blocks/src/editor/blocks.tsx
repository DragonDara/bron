import { ROOT_NODE, useEditor, useNode } from '@craftjs/core'
import { type FC, type ReactNode, useCallback } from 'react'
import { cn } from '@ury/ui'
import {
  MenuAutoSections,
  MenuBlockContent,
  menuContainerStyle,
} from '../MenuRenderer'
import { BLOCK_LABELS, isRecord, useEditorPayload } from './editor-context'
import { usePlacedCatalog } from './editor-hooks'

type CraftMetadata = {
  displayName: string
  props: Record<string, unknown>
}
type CraftBlock<P> = FC<P> & { craft: CraftMetadata }

function defineBlock<P>(component: FC<P>, craft: CraftMetadata): CraftBlock<P> {
  return Object.assign(component, { craft })
}

function useBlockProps(): Record<string, unknown> {
  const { props } = useNode((node) => ({ props: node.data.props }))
  return isRecord(props) ? props : {}
}

/** Selectable/draggable wrapper drawn around every leaf block on the canvas. */
function BlockFrame({ name, children }: { name: string; children: ReactNode }) {
  const {
    connectors: { connect, drag },
    selected,
    hovered,
  } = useNode((node) => ({
    selected: node.events.selected,
    hovered: node.events.hovered,
  }))
  const { enabled } = useEditor((state) => ({ enabled: state.options.enabled }))
  const ref = useCallback(
    (element: HTMLDivElement | null) => {
      if (element) connect(drag(element))
    },
    [connect, drag],
  )

  return (
    <div
      ref={ref}
      data-menu-block={name}
      className={cn(
        'relative min-h-6 rounded-sm',
        enabled && 'cursor-pointer',
        selected
          ? 'outline outline-2 -outline-offset-2 outline-primary'
          : enabled && hovered && 'outline-dashed outline-1 -outline-offset-1 outline-primary',
      )}
    >
      {selected && (
        <span className="pointer-events-none absolute left-2 top-0 z-10 -translate-y-1/2 rounded bg-primary px-1.5 py-0.5 text-[10px] font-medium leading-none text-primary-foreground">
          {BLOCK_LABELS[name] ?? name}
        </span>
      )}
      {children}
    </div>
  )
}

function BlockPlaceholder({ children }: { children: ReactNode }) {
  return (
    <div className="m-2 rounded-md border border-dashed border-border bg-muted/50 p-4 text-center text-sm text-muted-foreground">
      {children}
    </div>
  )
}

function LeafBlock({
  name,
  missing,
  empty,
}: {
  name: string
  missing?: ReactNode
  empty?: ReactNode
}) {
  const props = useBlockProps()
  return (
    <BlockFrame name={name}>
      <MenuBlockContent
        name={name}
        props={props}
        empty={empty ? <BlockPlaceholder>{empty}</BlockPlaceholder> : null}
      >
        {missing ? <BlockPlaceholder>{missing}</BlockPlaceholder> : null}
      </MenuBlockContent>
    </BlockFrame>
  )
}

export const ContainerBlock = defineBlock(
  function ContainerBlockView({ children }: { children?: ReactNode }) {
    const {
      id,
      connectors: { connect, drag },
    } = useNode()
    const props = useBlockProps()
    const isRoot = id === ROOT_NODE
    const ref = useCallback(
      (element: HTMLDivElement | null) => {
        if (!element) return
        if (isRoot) connect(element)
        else connect(drag(element))
      },
      [connect, drag, isRoot],
    )

    return (
      <div
        ref={ref}
        className={cn(
          isRoot ? 'menu-layout min-h-[50vh] pb-8' : 'menu-block-container min-h-16',
        )}
        style={menuContainerStyle(props)}
      >
        {children}
        {isRoot && <EditorAutoSections />}
      </div>
    )
  },
  { displayName: 'ContainerBlock', props: {} },
)

/** Previews catalog sections the guest page appends automatically. */
function EditorAutoSections() {
  const payload = useEditorPayload()
  const placed = usePlacedCatalog()
  const courseNames = new Set(payload.catalog.courses.map((course) => course.name))
  const hasAutoSections = payload.catalog.items.some(
    (item) =>
      !placed.items.has(item.item_code) &&
      (!item.course ||
        !courseNames.has(item.course) ||
        !placed.courses.has(item.course)),
  )
  if (!hasAutoSections) return null

  return (
    <div className="grid gap-8 rounded-md border border-dashed border-border p-2">
      <p className="text-center text-xs text-muted-foreground">
        Not placed in the layout: guests see these categories automatically at
        the end of the menu.
      </p>
      <MenuAutoSections />
    </div>
  )
}

export const HeaderBlock = defineBlock(
  function HeaderBlockView() {
    return <LeafBlock name="HeaderBlock" />
  },
  {
    displayName: 'HeaderBlock',
    props: {
      showLogo: true,
      showBanner: true,
      showAddress: true,
      showSocialMedia: true,
    },
  },
)

export const CategoryBlock = defineBlock(
  // `course` is read through useNode; the prop keeps createElement typed.
  function CategoryBlockView(_props: { course?: string }) {
    return (
      <LeafBlock
        name="CategoryBlock"
        missing="Select a category in settings."
        empty="This category has no items yet."
      />
    )
  },
  { displayName: 'CategoryBlock', props: { course: '' } },
)

export const FeaturedBlock = defineBlock(
  function FeaturedBlockView() {
    return (
      <LeafBlock
        name="FeaturedBlock"
        empty="Mark menu items as featured to show them here."
      />
    )
  },
  { displayName: 'FeaturedBlock', props: {} },
)

export const ItemBlock = defineBlock(
  function ItemBlockView(_props: { item_code?: string }) {
    return <LeafBlock name="ItemBlock" missing="Select an item in settings." />
  },
  { displayName: 'ItemBlock', props: { item_code: '' } },
)

export const NavigatorBlock = defineBlock(
  function NavigatorBlockView() {
    return (
      <LeafBlock
        name="NavigatorBlock"
        empty="Navigation appears when categories have items."
      />
    )
  },
  { displayName: 'NavigatorBlock', props: {} },
)

export const HeadingElement = defineBlock(
  function HeadingElementView(_props: { text?: string }) {
    return <LeafBlock name="HeadingElement" />
  },
  { displayName: 'HeadingElement', props: { text: 'Heading' } },
)

export const TextElement = defineBlock(
  function TextElementView(_props: { text?: string }) {
    return <LeafBlock name="TextElement" />
  },
  { displayName: 'TextElement', props: { text: 'Text' } },
)

export const MENU_BLOCK_RESOLVER = {
  ContainerBlock,
  HeaderBlock,
  CategoryBlock,
  FeaturedBlock,
  ItemBlock,
  NavigatorBlock,
  HeadingElement,
  TextElement,
  Heading: HeadingElement,
  Text: TextElement,
}
