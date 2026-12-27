import { ChevronLeft, ChevronRight } from 'lucide-react'
import {
  type KeyboardEvent,
  type PointerEvent,
  useCallback,
  useState,
} from 'react'
import { cn } from '@ury/ui'

export interface PanelSize {
  width: number
  open: boolean
}

const MIN_WIDTH = 224
const MAX_WIDTH = 420
/** Dragging a panel narrower than this folds it away. */
const COLLAPSE_BELOW = 160
const KEY_STEP = 16

/** A side panel width kept in localStorage, so it survives reloads. */
export function usePanelSize(key: string, defaultWidth: number) {
  const [size, setSize] = useState<PanelSize>(() => readSize(key, defaultWidth))
  const update = useCallback(
    (next: PanelSize) => {
      setSize(next)
      try {
        window.localStorage.setItem(key, JSON.stringify(next))
      } catch {
        // Private browsing may refuse storage; the size still applies now.
      }
    },
    [key],
  )
  return [size, update] as const
}

function readSize(key: string, defaultWidth: number): PanelSize {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(key) ?? 'null')
    if (stored && typeof stored === 'object' && 'width' in stored && 'open' in stored) {
      return { width: clampWidth(Number(stored.width) || defaultWidth), open: stored.open !== false }
    }
  } catch {
    // Fall back to the default size.
  }
  return { width: defaultWidth, open: true }
}

function clampWidth(width: number): number {
  return Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, width))
}

export function PanelResizer({
  side,
  label,
  hideLabel,
  showLabel,
  size,
  onResize,
}: {
  side: 'left' | 'right'
  label: string
  hideLabel: string
  showLabel: string
  size: PanelSize
  onResize: (size: PanelSize) => void
}) {
  // Dragging away from the canvas widens the panel on that side.
  const direction = side === 'left' ? 1 : -1
  const resizeTo = (width: number) =>
    onResize(
      width < COLLAPSE_BELOW
        ? { width: size.width, open: false }
        : { width: clampWidth(width), open: true },
    )

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || (event.target as Element).closest('button')) return
    event.preventDefault()
    const handle = event.currentTarget
    const startX = event.clientX
    const startWidth = size.open ? size.width : 0
    handle.setPointerCapture?.(event.pointerId)
    const move = (next: globalThis.PointerEvent) =>
      resizeTo(startWidth + (next.clientX - startX) * direction)
    const stop = () => {
      handle.removeEventListener('pointermove', move)
      handle.removeEventListener('pointerup', stop)
      handle.removeEventListener('pointercancel', stop)
    }
    handle.addEventListener('pointermove', move)
    handle.addEventListener('pointerup', stop)
    handle.addEventListener('pointercancel', stop)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const delta = (event.key === 'ArrowRight' ? KEY_STEP : -KEY_STEP) * direction
    if (!size.open) {
      if (delta > 0) onResize({ ...size, open: true })
      return
    }
    onResize({ open: true, width: clampWidth(size.width + delta) })
  }

  const toggle = () => onResize({ ...size, open: !size.open })
  const Chevron = (side === 'left') === size.open ? ChevronLeft : ChevronRight

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={size.open ? size.width : 0}
      aria-valuemin={0}
      aria-valuemax={MAX_WIDTH}
      tabIndex={0}
      className="group relative z-10 cursor-col-resize touch-none bg-border transition-colors hover:bg-primary/60 focus-visible:bg-primary max-lg:hidden"
      onPointerDown={startDrag}
      onKeyDown={onKeyDown}
      onDoubleClick={toggle}
    >
      <button
        type="button"
        aria-label={size.open ? hideLabel : showLabel}
        className={cn(
          'absolute top-1/2 flex h-10 w-4 -translate-y-1/2 items-center justify-center rounded border border-border bg-card text-muted-foreground shadow-sm',
          // A folded panel leaves the handle on the screen edge.
          size.open ? 'left-1/2 -translate-x-1/2' : side === 'left' ? 'left-0' : 'right-0',
        )}
        onClick={toggle}
      >
        <Chevron aria-hidden className="size-3" />
      </button>
    </div>
  )
}
