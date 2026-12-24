import { ROOT_NODE, useEditor, useNode, type Node as CraftNode } from '@craftjs/core'
import { type FC, type ReactNode, useCallback, useEffect, useRef } from 'react'
import { cn } from '@ury/ui'
import {
  MenuBackdrop,
  MenuBlockContent,
  menuContainerStyle,
} from '../MenuRenderer'
import { BlockToolbar } from './BlockToolbar'
import { isRecord } from './editor-context'

type CraftMetadata = {
  displayName: string
  props: Record<string, unknown>
  rules?: {
    canDrag?: () => boolean
    canMoveIn?: (nodes: CraftNode[]) => boolean
  }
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
      {selected && enabled && <BlockToolbar name={name} />}
      {children}
    </div>
  )
}

/** Text of a selected heading or text block, edited directly on the canvas. */
function InlineText({ text }: { text: string }) {
  const { id, selected } = useNode((node) => ({ selected: node.events.selected }))
  const { actions, enabled } = useEditor((state) => ({
    enabled: state.options.enabled,
  }))
  const element = useRef<HTMLElement | null>(null)
  const editable = selected && enabled

  // Writing the text only when it differs keeps the caret while typing.
  useEffect(() => {
    if (element.current && element.current.textContent !== text) {
      element.current.textContent = text
    }
  }, [text])

  const setDraggable = (draggable: boolean) => {
    const frame = element.current?.closest('[data-menu-block]')
    frame?.setAttribute('draggable', String(draggable))
  }

  return (
    // The DOM translator skips <code>, so it never rewrites the guest's text.
    <code
      ref={element}
      translate="no"
      className="block cursor-text whitespace-pre-wrap font-[inherit] outline-none"
      contentEditable={editable ? 'plaintext-only' : false}
      suppressContentEditableWarning
      aria-label={editable ? 'Edit text on the menu' : undefined}
      role={editable ? 'textbox' : undefined}
      onFocus={() => setDraggable(false)}
      onBlur={() => setDraggable(true)}
      onInput={(event) => {
        const value = event.currentTarget.textContent ?? ''
        actions.history.throttle(500).setProp(id, (props: Record<string, unknown>) => {
          props.text = value
        })
      }}
    />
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
  editableText,
}: {
  name: string
  missing?: ReactNode
  empty?: ReactNode
  editableText?: boolean
}) {
  const props = useBlockProps()
  const { id } = useNode()
  return (
    <BlockFrame name={name}>
      <MenuBlockContent
        name={name}
        props={props}
        nodeId={id}
        empty={empty ? <BlockPlaceholder>{empty}</BlockPlaceholder> : null}
        renderText={editableText ? (text) => <InlineText text={text} /> : undefined}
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
        <MenuBackdrop props={props} />
        {children}
      </div>
    )
  },
  { displayName: 'ContainerBlock', props: {} },
)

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
    // The header always opens the menu, as in Biztro.
    rules: { canDrag: () => false },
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

/** A named group of categories with a cover, shown as a card in navigation. */
export const MenuSectionBlock = defineBlock(
  function MenuSectionBlockView({
    children,
  }: {
    children?: ReactNode
    title?: string
    coverImage?: string
  }) {
    const {
      connectors: { connect, drag },
      selected,
      hovered,
      empty,
    } = useNode((node) => ({
      selected: node.events.selected,
      hovered: node.events.hovered,
      empty: node.data.nodes.length === 0,
    }))
    const props = useBlockProps()
    const { enabled } = useEditor((state) => ({ enabled: state.options.enabled }))
    const ref = useCallback(
      (element: HTMLDivElement | null) => {
        if (element) connect(drag(element))
      },
      [connect, drag],
    )
    const title = typeof props.title === 'string' ? props.title : ''

    return (
      <div
        ref={ref}
        data-menu-block="MenuSectionBlock"
        className={cn(
          'menu-section relative min-h-16 rounded-md border border-dashed border-border pb-2 pt-1',
          selected && 'outline outline-2 -outline-offset-2 outline-primary',
          !selected && enabled && hovered && 'outline-dashed outline-1 outline-primary',
        )}
      >
        {selected && enabled && <BlockToolbar name="MenuSectionBlock" />}
        <p className="text-center text-xs font-semibold uppercase opacity-60">
          {title || 'Menu section'}
        </p>
        {children}
        {empty && <BlockPlaceholder>Drag categories into this section.</BlockPlaceholder>}
      </div>
    )
  },
  {
    displayName: 'MenuSectionBlock',
    props: { title: '', coverImage: '' },
    rules: {
      canMoveIn: (nodes: CraftNode[]) =>
        nodes.every((node) =>
          ['CategoryBlock', 'ItemBlock', 'HeadingElement', 'TextElement'].includes(
            node.data.name,
          ),
        ),
    },
  },
)

export const HeadingElement = defineBlock(
  function HeadingElementView(_props: { text?: string }) {
    return <LeafBlock name="HeadingElement" editableText />
  },
  { displayName: 'HeadingElement', props: { text: 'Heading' } },
)

export const TextElement = defineBlock(
  function TextElementView(_props: { text?: string }) {
    return <LeafBlock name="TextElement" editableText />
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
  MenuSectionBlock,
  HeadingElement,
  TextElement,
  Heading: HeadingElement,
  Text: TextElement,
}
