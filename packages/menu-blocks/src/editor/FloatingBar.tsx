import { ROOT_NODE, useEditor } from '@craftjs/core'
import {
  Clipboard,
  ClipboardPaste,
  Lock,
  LockOpen,
  Monitor,
  Redo2,
  TabletSmartphone,
  Undo2,
  type LucideIcon,
} from 'lucide-react'
import { useContext, useEffect } from 'react'
import { Button } from '@ury/ui'
import { isRecord, StyleClipboardContext } from './editor-context'
import { styleProps } from './style-options'

export type EditorDevice = 'mobile' | 'desktop'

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
  const clipboard = useContext(StyleClipboardContext)
  const { actions, canUndo, canRedo, enabled, selected } = useEditor(
    (state, query) => {
      const selectedId = query.getEvent('selected').first()
      const node = selectedId ? state.nodes[selectedId] : undefined
      return {
        enabled: state.options.enabled,
        canUndo: query.history.canUndo(),
        canRedo: query.history.canRedo(),
        selected:
          node !== undefined && selectedId !== ROOT_NODE
            ? {
                id: selectedId,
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
    if (selected) clipboard.copy(styleProps(selected.props))
  }
  const paste = () => {
    const copied = clipboard.copied
    if (!enabled || !selected || !copied) return
    actions.setProp(selected.id, (props: Record<string, unknown>) => {
      Object.assign(props, copied)
    })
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
      data-tour="toolbar"
      className="pointer-events-auto flex h-12 min-w-[200px] items-center justify-between rounded-full bg-foreground px-1 text-background shadow-lg"
    >
      <BarButton icon={Undo2} label="Undo" shortcut="Control+Z" disabled={!enabled || !canUndo} onClick={undo} />
      <BarButton icon={Redo2} label="Redo" shortcut="Control+Shift+Z Control+Y" disabled={!enabled || !canRedo} onClick={redo} />
      <Divider />
      <BarButton
        icon={device === 'mobile' ? Monitor : TabletSmartphone}
        label={device === 'mobile' ? 'Switch to desktop' : 'Switch to mobile'}
        onClick={() => onDeviceChange(device === 'mobile' ? 'desktop' : 'mobile')}
      />
      <Divider />
      <BarButton icon={Clipboard} label="Copy style" disabled={!enabled || !selected} onClick={copy} />
      <BarButton
        icon={ClipboardPaste}
        label="Paste style"
        disabled={!enabled || !selected || !clipboard.copied}
        onClick={paste}
      />
      <Divider />
      <BarButton
        icon={enabled ? LockOpen : Lock}
        label={enabled ? 'Lock editing' : 'Unlock editing'}
        pressed={!enabled}
        onClick={toggleLock}
      />
    </div>
  )
}

function Divider() {
  return <span aria-hidden className="mx-1 h-6 w-px bg-background/30" />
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
      className="size-10 rounded-full text-background hover:bg-background/15 hover:text-background disabled:opacity-40"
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
