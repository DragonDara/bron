import { ROOT_NODE, useEditor, useNode } from '@craftjs/core'
import {
  ArrowDown,
  ArrowUp,
  ClipboardPaste,
  CopyPlus,
  CornerLeftUp,
  GripVertical,
  Paintbrush,
  Trash2,
  type LucideIcon,
} from 'lucide-react'
import { createElement, useCallback, useContext } from 'react'
import { cn } from '@ury/ui'
import {
  BLOCK_LABELS,
  DeleteBlockContext,
  isRecord,
  StyleClipboardContext,
} from './editor-context'
import { useInsertBlock } from './editor-hooks'
import { styleProps } from './style-options'

/** Actions shown on the selected block, as in Biztro's canvas overlay. */
export function BlockToolbar({ name }: { name: string }) {
  const {
    id,
    parent,
    props,
    connectors: { drag },
  } = useNode((node) => ({
    parent: node.data.parent,
    props: node.data.props,
  }))
  const { actions, query, index, siblings } = useEditor((state) => {
    const parentNode = state.nodes[state.nodes[id]?.data.parent ?? '']
    const children = parentNode?.data.nodes ?? []
    return { index: children.indexOf(id), siblings: children.length }
  })
  const clipboard = useContext(StyleClipboardContext)
  const deleteBlock = useContext(DeleteBlockContext)
  const insert = useInsertBlock()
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
  const duplicate = () => {
    const component = query.getOptions().resolver[name]
    if (component) {
      insert(createElement(component, JSON.parse(JSON.stringify(ownProps)) as object))
    }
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
        'absolute right-1 z-20 flex items-center gap-0.5 rounded-md bg-primary p-0.5 text-primary-foreground shadow',
        // Sit above the block; the first one has no room there inside the frame.
        parent === ROOT_NODE && index === 0 ? 'top-1' : 'bottom-full',
      )}
      contentEditable={false}
    >
      <span className="px-1 text-[10px] font-medium leading-none">
        {BLOCK_LABELS[name] ?? name}
      </span>
      <span
        ref={dragRef}
        className="flex size-6 cursor-grab items-center justify-center"
        title="Drag block"
      >
        <GripVertical aria-hidden className="size-3.5" />
      </span>
      <ToolbarButton
        icon={ArrowUp}
        label="Move up"
        disabled={index <= 0}
        onClick={() => move(-1)}
      />
      <ToolbarButton
        icon={ArrowDown}
        label="Move down"
        disabled={index < 0 || index >= siblings - 1}
        onClick={() => move(1)}
      />
      <ToolbarButton icon={CopyPlus} label="Duplicate block" onClick={duplicate} />
      <ToolbarButton
        icon={Paintbrush}
        label="Copy style"
        onClick={() => clipboard.copy(styleProps(ownProps))}
      />
      <ToolbarButton
        icon={ClipboardPaste}
        label="Paste style"
        disabled={!clipboard.copied}
        onClick={paste}
      />
      <ToolbarButton
        icon={CornerLeftUp}
        label="Select parent"
        onClick={() => actions.selectNode(parent ?? ROOT_NODE)}
      />
      <ToolbarButton
        icon={Trash2}
        label="Remove block"
        onClick={() => deleteBlock(id)}
      />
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
        'flex size-6 items-center justify-center rounded hover:bg-black/20',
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
