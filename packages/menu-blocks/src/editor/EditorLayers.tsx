import { ROOT_NODE, useEditor } from '@craftjs/core'
import { Layers, useLayer } from '@craftjs/layers'
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ChevronsUpDown,
  Eye,
  EyeOff,
  Heading,
  LayoutList,
  LayoutPanelTop,
  LayoutTemplate,
  List,
  Navigation,
  Pencil,
  SquareDashed,
  Star,
  Type,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react'
import { type ReactNode, useCallback, useState } from 'react'
import { Button, cn } from '@ury/ui'
import { blockLabel, isRecord, useEditorPayload } from './editor-context'

const LAYER_ICONS: Record<string, LucideIcon> = {
  ContainerBlock: LayoutTemplate,
  HeaderBlock: LayoutPanelTop,
  NavigatorBlock: Navigation,
  MenuSectionBlock: LayoutList,
  CategoryBlock: List,
  ItemBlock: UtensilsCrossed,
  FeaturedBlock: Star,
  HeadingElement: Heading,
  Heading,
  TextElement: Type,
  Text: Type,
}

export function LayersPanel() {
  return (
    <section aria-label="Layers" data-tour="layers" className="-mx-3 border-t border-border pt-2 text-sm">
      <h2 className="sr-only">Layers</h2>
      <Layers expandRootOnLoad renderLayer={EditorLayer} />
    </section>
  )
}

function EditorLayer({ children }: { children?: ReactNode }) {
  const {
    id,
    depth,
    expanded,
    connectors: { layer, drag, layerHeader },
    actions: { toggleLayer },
  } = useLayer((current) => ({ expanded: current.expanded }))
  const payload = useEditorPayload()
  const {
    actions,
    enabled,
    hidden,
    selected,
    name,
    props,
    custom,
    parentId,
    index,
    siblingCount,
    childCount,
    moveable,
  } = useEditor((state, query) => {
    const node = state.nodes[id]
    const parent = node?.data.parent ?? null
    const siblings = parent ? (state.nodes[parent]?.data.nodes ?? []) : []
    return {
      // Craft throws when asked to move a block that cannot be dragged.
      moveable: Boolean(node) && id !== ROOT_NODE && query.node(id).isDraggable(),
      enabled: state.options.enabled,
      hidden: node?.data.hidden === true,
      selected: query.getEvent('selected').contains(id),
      name: node?.data.name ?? '',
      props: node?.data.props,
      custom: node?.data.custom as unknown,
      parentId: parent,
      index: siblings.indexOf(id),
      siblingCount: siblings.length,
      childCount: node?.data.nodes.length ?? 0,
    }
  })
  const isRoot = id === ROOT_NODE
  const label = blockLabel(name, isRecord(props) ? props : {}, payload, custom)
  const [draft, setDraft] = useState<string | null>(null)
  const Icon = LAYER_ICONS[name] ?? SquareDashed

  const rename = () => {
    if (draft === null) return
    const next = draft.trim()
    actions.setCustom(id, (value: Record<string, unknown>) => {
      if (next && next !== blockLabel(name, isRecord(props) ? props : {}, payload)) {
        value.label = next
      } else {
        delete value.label
      }
    })
    setDraft(null)
  }

  const layerRef = useCallback(
    (element: HTMLDivElement | null) => {
      if (element) layer(element)
    },
    [layer],
  )
  const dragRef = useCallback(
    (element: HTMLDivElement | null) => {
      if (element && !isRoot) drag(element)
    },
    [drag, isRoot],
  )
  const headerRef = useCallback(
    (element: HTMLDivElement | null) => {
      if (element) layerHeader(element)
    },
    [layerHeader],
  )

  const move = (offset: -1 | 1) => {
    if (!parentId) return
    // Craft inserts before `index`, so moving down skips past the node itself.
    actions.move(id, parentId, offset < 0 ? index - 1 : index + 2)
  }

  return (
    <div ref={layerRef} data-layer-id={id}>
      <div
        ref={dragRef}
        className={cn(
          'group flex items-center gap-1 rounded-sm py-1 pr-1',
          selected ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
          hidden && 'opacity-60',
        )}
        style={{ paddingLeft: `${0.25 + depth * 0.75}rem` }}
      >
        {isRoot ? (
          <span className="size-6 shrink-0" aria-hidden />
        ) : (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-6 shrink-0"
            aria-pressed={hidden}
            disabled={!enabled}
            onClick={() => actions.setHidden(id, !hidden)}
          >
            {hidden ? (
              <EyeOff aria-hidden className="size-3.5" />
            ) : (
              <Eye aria-hidden className="size-3.5" />
            )}
            <span className="sr-only">{hidden ? 'Show block' : 'Hide block'}</span>
          </Button>
        )}
        <div ref={headerRef} className="flex min-w-0 flex-1 items-center gap-1">
          <Icon aria-hidden className="size-3.5 shrink-0" />
          {draft === null ? (
            <button
              type="button"
              className={cn(
                'min-w-0 flex-1 truncate text-left text-xs',
                !isRoot && enabled && 'cursor-grab',
              )}
              onClick={() => actions.selectNode(id)}
              onDoubleClick={() => enabled && !isRoot && setDraft(label)}
            >
              <span className="sr-only">Select </span>
              {label}
            </button>
          ) : (
            <input
              autoFocus
              aria-label="Layer name"
              className="min-w-0 flex-1 rounded border border-input bg-background px-1 text-xs text-foreground"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={rename}
              onKeyDown={(event) => {
                if (event.key === 'Enter') rename()
                if (event.key === 'Escape') setDraft(null)
              }}
            />
          )}
        </div>
        {!isRoot && (
          <div className="flex shrink-0 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-6"
              disabled={!enabled}
              onClick={() => setDraft(label)}
            >
              <Pencil aria-hidden className="size-3" />
              <span className="sr-only">Rename layer</span>
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-6"
              disabled={!enabled || !moveable || index <= 0}
              onClick={() => move(-1)}
            >
              <ChevronUp aria-hidden className="size-3.5" />
              <span className="sr-only">Move up</span>
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-6"
              disabled={!enabled || !moveable || index < 0 || index >= siblingCount - 1}
              onClick={() => move(1)}
            >
              <ChevronDown aria-hidden className="size-3.5" />
              <span className="sr-only">Move down</span>
            </Button>
          </div>
        )}
        {childCount > 0 && (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-6 shrink-0"
            aria-expanded={expanded}
            onClick={() => toggleLayer()}
          >
            {expanded ? (
              <ChevronsUpDown aria-hidden className="size-3.5" />
            ) : (
              <ChevronRight aria-hidden className="size-3.5" />
            )}
            <span className="sr-only">Toggle children</span>
          </Button>
        )}
      </div>
      {children}
    </div>
  )
}
