import { ROOT_NODE, useEditor } from '@craftjs/core'
import {
  ClipboardPaste,
  Copy,
  Lock,
  Monitor,
  Redo2,
  Smartphone,
  Undo2,
  Unlock,
  type LucideIcon,
} from 'lucide-react'
import { createElement, type ElementType, useEffect, useState } from 'react'
import { Button, cn } from '@ury/ui'
import { MENU_BLOCK_RESOLVER } from './blocks'
import { isRecord } from './editor-context'
import { useInsertBlock } from './editor-hooks'

export type EditorDevice = 'mobile' | 'desktop'

type CopiedBlock = { name: string; props: Record<string, unknown> }

const BLOCK_COMPONENTS: Record<string, ElementType> = MENU_BLOCK_RESOLVER

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
  )
}

export function FloatingBar({
  device,
  onDeviceChange,
}: {
  device: EditorDevice
  onDeviceChange: (device: EditorDevice) => void
}) {
  const insert = useInsertBlock()
  const [copied, setCopied] = useState<CopiedBlock | null>(null)
  const { actions, canUndo, canRedo, enabled, copyable } = useEditor(
    (state, query) => {
      const selectedId = query.getEvent('selected').first()
      const node = selectedId ? state.nodes[selectedId] : undefined
      return {
        enabled: state.options.enabled,
        canUndo: query.history.canUndo(),
        canRedo: query.history.canRedo(),
        copyable:
          node !== undefined &&
          selectedId !== ROOT_NODE &&
          !node.data.isCanvas &&
          node.data.name in BLOCK_COMPONENTS
            ? {
                name: node.data.name,
                props: isRecord(node.data.props) ? node.data.props : {},
              }
            : null,
      }
    },
  )

  const undo = () => {
    if (enabled && canUndo) actions.history.undo()
  }
  const redo = () => {
    if (enabled && canRedo) actions.history.redo()
  }
  const copy = () => {
    if (!copyable) return
    setCopied({
      name: copyable.name,
      props: JSON.parse(JSON.stringify(copyable.props)) as Record<string, unknown>,
    })
  }
  const paste = () => {
    const Component = copied ? BLOCK_COMPONENTS[copied.name] : undefined
    if (!enabled || !copied || !Component) return
    insert(createElement(Component, copied.props))
  }
  const toggleLock = () => {
    if (enabled) actions.selectNode()
    actions.setOptions((options) => {
      options.enabled = !enabled
    })
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return
      if (isEditableTarget(event.target)) return
      const key = event.key.toLowerCase()
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault()
        if (enabled && canUndo) actions.history.undo()
      } else if ((key === 'z' && event.shiftKey) || key === 'y') {
        event.preventDefault()
        if (enabled && canRedo) actions.history.redo()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [actions, canRedo, canUndo, enabled])

  return (
    <div
      role="toolbar"
      aria-label="Editor tools"
      className="pointer-events-auto flex items-center gap-0.5 rounded-full border border-border bg-card p-1 text-card-foreground shadow-lg"
    >
      <BarButton icon={Undo2} label="Undo" shortcut="Control+Z" disabled={!enabled || !canUndo} onClick={undo} />
      <BarButton icon={Redo2} label="Redo" shortcut="Control+Shift+Z Control+Y" disabled={!enabled || !canRedo} onClick={redo} />
      <Divider />
      <BarButton
        icon={Smartphone}
        label="Mobile"
        pressed={device === 'mobile'}
        onClick={() => onDeviceChange('mobile')}
      />
      <BarButton
        icon={Monitor}
        label="Desktop"
        pressed={device === 'desktop'}
        onClick={() => onDeviceChange('desktop')}
      />
      <Divider />
      <BarButton icon={Copy} label="Copy block" disabled={!enabled || !copyable} onClick={copy} />
      <BarButton
        icon={ClipboardPaste}
        label="Paste block"
        disabled={!enabled || !copied}
        onClick={paste}
      />
      <Divider />
      <BarButton
        icon={enabled ? Unlock : Lock}
        label={enabled ? 'Lock editing' : 'Unlock editing'}
        pressed={!enabled}
        onClick={toggleLock}
      />
    </div>
  )
}

function Divider() {
  return <span aria-hidden className="mx-0.5 h-5 w-px bg-border" />
}

function BarButton({
  icon: Icon,
  label,
  shortcut,
  pressed,
  disabled,
  onClick,
}: {
  icon: LucideIcon
  label: string
  shortcut?: string
  pressed?: boolean
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      className={cn('size-8 rounded-full', pressed && 'bg-muted text-primary')}
      title={label}
      aria-label={label}
      aria-keyshortcuts={shortcut}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon aria-hidden className="size-4" />
    </Button>
  )
}
