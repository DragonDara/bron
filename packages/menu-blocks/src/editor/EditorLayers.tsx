import { ROOT_NODE, useEditor } from '@craftjs/core'
import { Layers, useLayer } from '@craftjs/layers'
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ChevronsUpDown,
  Eye,
  EyeOff,
} from 'lucide-react'
import { type ReactNode, useCallback } from 'react'
import { Button, cn } from '@ury/ui'
import { blockLabel, isRecord, useEditorPayload } from './editor-context'
import { PanelHeading } from './EditorSidebar'

export function LayersPanel() {
  return (
    <section aria-label="Layers" className="space-y-2">
      <PanelHeading title="Layers" hint="Drag layers to reorder blocks." />
      <div className="rounded-md border border-border bg-background py-1 text-sm">
        <Layers expandRootOnLoad renderLayer={EditorLayer} />
      </div>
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
    parentId,
    index,
    siblingCount,
    childCount,
  } = useEditor((state, query) => {
    const node = state.nodes[id]
    const parent = node?.data.parent ?? null
    const siblings = parent ? (state.nodes[parent]?.data.nodes ?? []) : []
    return {
      enabled: state.options.enabled,
      hidden: node?.data.hidden === true,
      selected: query.getEvent('selected').contains(id),
      name: node?.data.name ?? '',
      props: node?.data.props,
      parentId: parent,
      index: siblings.indexOf(id),
      siblingCount: siblings.length,
      childCount: node?.data.nodes.length ?? 0,
    }
  })
  const isRoot = id === ROOT_NODE
  const label = blockLabel(name, isRecord(props) ? props : {}, payload)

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
        <div ref={headerRef} className="flex min-w-0 flex-1 items-center">
          <button
            type="button"
            className={cn(
              'min-w-0 flex-1 truncate text-left text-xs',
              !isRoot && enabled && 'cursor-grab',
            )}
            onClick={() => actions.selectNode(id)}
          >
            <span className="sr-only">Select </span>
            {label}
          </button>
        </div>
        {!isRoot && (
          <div className="flex shrink-0 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-6"
              disabled={!enabled || index <= 0}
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
              disabled={!enabled || index < 0 || index >= siblingCount - 1}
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
