import { ROOT_NODE, useEditor, useNode } from '@craftjs/core'
import {
  ArrowDown,
  ArrowUp,
  Clipboard,
  ClipboardPaste,
  Move,
  SquareMousePointer,
  Trash,
  type LucideIcon,
} from 'lucide-react'
import { useCallback, useContext } from 'react'
import { cn } from '@ury/ui'
import {
  blockLabel,
  DeleteBlockContext,
  isRecord,
  StyleClipboardContext,
  useEditorPayload,
} from './editor-context'
import { styleProps } from './style-options'

/** Actions shown on the selected block, in the order of Biztro's canvas overlay. */
export function BlockToolbar({ name }: { name: string }) {
  const {
    id,
    parent,
    props,
    custom,
    connectors: { drag },
  } = useNode((node) => ({
    parent: node.data.parent,
    props: node.data.props,
    custom: node.data.custom,
  }))
  const { actions, index, siblings, moveable, deletable } = useEditor(
    (state, query) => {
      const parentNode = state.nodes[state.nodes[id]?.data.parent ?? '']
      const children = parentNode?.data.nodes ?? []
      // The collector can run once more right after this block is deleted.
      const exists = id !== ROOT_NODE && Boolean(state.nodes[id])
      return {
        index: children.indexOf(id),
        siblings: children.length,
        moveable: exists && query.node(id).isDraggable(),
        deletable: exists && query.node(id).isDeletable(),
      }
    },
  )
  const payload = useEditorPayload()
  const clipboard = useContext(StyleClipboardContext)
  const deleteBlock = useContext(DeleteBlockContext)
  const dragRef = useCallback(
    (element: HTMLSpanElement | null) => {
      if (element) drag(element)
    },
    [drag],
  )
  const ownProps = isRecord(props) ? props : {}

  const move = (offset: -1 | 1) => {
    if (!parent) return
    // Craft inserts before `index`, so moving down skips past the node itself.
    actions.move(id, parent, offset < 0 ? index - 1 : index + 2)
  }
  const paste = () => {
    const copied = clipboard.copied
    if (!copied) return
    actions.setProp(id, (next: Record<string, unknown>) => {
      Object.assign(next, copied)
    })
  }

  return (
    <div
      role="toolbar"
      aria-label="Block actions"
      className={cn(
        'absolute left-0 z-20 flex h-6 items-center gap-1 rounded-md bg-foreground px-2 text-xs text-background shadow-sm',
        // Sit above the block; the first one has no room there inside the frame.
        parent === ROOT_NODE && index === 0 ? 'top-1' : 'bottom-full',
      )}
      contentEditable={false}
    >
      <span className="max-w-40 truncate pr-1 font-medium leading-none">
        {blockLabel(name, ownProps, payload, custom)}
      </span>
      {moveable && (
        <span
          ref={dragRef}
          className="flex size-5 cursor-move items-center justify-center"
          title="Drag block"
        >
          <Move aria-hidden className="size-3" />
        </span>
      )}
      {id !== ROOT_NODE && (
        <>
          <ToolbarButton
            icon={ArrowUp}
            label="Move up"
            disabled={!moveable || index <= 0}
            onClick={() => move(-1)}
          />
          <ToolbarButton
            icon={ArrowDown}
            label="Move down"
            disabled={!moveable || index < 0 || index >= siblings - 1}
            onClick={() => move(1)}
          />
        </>
      )}
      {deletable && (
        <ToolbarButton icon={Trash} label="Remove block" onClick={() => deleteBlock(id)} />
      )}
      <ToolbarButton
        icon={Clipboard}
        label="Copy style"
        onClick={() => clipboard.copy(styleProps(ownProps))}
      />
      {clipboard.copied && (
        <ToolbarButton icon={ClipboardPaste} label="Paste style" onClick={paste} />
      )}
      {id !== ROOT_NODE && (
        <ToolbarButton
          icon={SquareMousePointer}
          label="Select parent"
          onClick={() => actions.selectNode(parent ?? ROOT_NODE)}
        />
      )}
    </div>
  )
}

function ToolbarButton({
  icon: Icon,
  label,
  disabled,
  onClick,
}: {
  icon: LucideIcon
  label: string
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      className={cn(
        'flex size-5 items-center justify-center rounded active:scale-90',
        disabled && 'opacity-40',
      )}
      onMouseDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation()
        onClick()
      }}
    >
      <Icon aria-hidden className="size-3.5" />
    </button>
  )
}
