import { type CSSProperties, useCallback, useEffect, useState } from 'react'
import { Button } from '@ury/ui'

/** Steps follow Biztro's tour; a step is skipped while its target is not shown. */
const STEPS: Array<{ target: string; title: string; content: string }> = [
  {
    target: 'categories',
    title: 'Categories and products',
    content: 'Your menu categories and products. Drag them onto the menu.',
  },
  {
    target: 'elements',
    title: 'Elements',
    content: 'Add headings, text, sections and other elements to the menu.',
  },
  {
    target: 'layers',
    title: 'Layers',
    content: 'Layers keep the menu organised. Drag them to change the order.',
  },
  {
    target: 'preview',
    title: 'Preview',
    content: 'See the menu on a phone or a desktop. Click a block to edit it.',
  },
  {
    target: 'toolbar',
    title: 'Tools',
    content: 'Undo and redo, copy and paste styles, lock editing.',
  },
  {
    target: 'themes',
    title: 'Themes',
    content: 'Pick colors and fonts for the menu, or create your own.',
  },
  {
    target: 'settings',
    title: 'Settings',
    content: 'Change the selected block: text size, alignment and more.',
  },
  {
    target: 'panels',
    title: 'Editor panels',
    content: 'Open elements, themes, layers and settings here.',
  },
  {
    target: 'publish',
    title: 'Publishing and QR code',
    content: 'When the menu is ready, publish it and share the QR code with guests.',
  },
]

const CARD_WIDTH = 320
const CARD_HEIGHT = 200
const GAP = 12

function findTarget(target: string): HTMLElement | null {
  const element = document.querySelector<HTMLElement>(`[data-tour="${target}"]`)
  if (!element) return null
  return element.checkVisibility?.() === false ? null : element
}

function cardPosition(rect: DOMRect): CSSProperties {
  const width = window.innerWidth
  const height = window.innerHeight
  const clamp = (value: number, max: number) =>
    Math.max(GAP, Math.min(value, max - GAP))
  if (width - rect.right >= CARD_WIDTH + 2 * GAP) {
    return { left: rect.right + GAP, top: clamp(rect.top, height - CARD_HEIGHT) }
  }
  if (rect.left >= CARD_WIDTH + 2 * GAP) {
    return {
      left: rect.left - CARD_WIDTH - GAP,
      top: clamp(rect.top, height - CARD_HEIGHT),
    }
  }
  const left = clamp(rect.left, width - CARD_WIDTH)
  return height - rect.bottom >= CARD_HEIGHT + GAP
    ? { left, top: rect.bottom + GAP }
    : { left, top: clamp(rect.top - CARD_HEIGHT - GAP, height - CARD_HEIGHT) }
}

export function EditorTour({ onClose }: { onClose: () => void }) {
  const [steps, setSteps] = useState<typeof STEPS>([])
  const [index, setIndex] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const step = steps[index]

  useEffect(() => {
    setSteps(STEPS.filter((candidate) => findTarget(candidate.target)))
    setIndex(0)
  }, [])

  const measure = useCallback(() => {
    if (step) setRect(findTarget(step.target)?.getBoundingClientRect() ?? null)
  }, [step])

  useEffect(() => {
    if (!step) return
    findTarget(step.target)?.scrollIntoView?.({ block: 'nearest' })
    measure()
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    return () => {
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
    }
  }, [measure, step])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  if (!step || !rect) return null
  const last = index === steps.length - 1

  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none fixed z-[60] rounded-md ring-2 ring-primary transition-all"
        style={{
          top: rect.top - 4,
          left: rect.left - 4,
          width: rect.width + 8,
          height: rect.height + 8,
          boxShadow: '0 0 0 9999px rgb(0 0 0 / 0.45)',
        }}
      />
      <div
        role="dialog"
        aria-label="Editor tour"
        className="fixed z-[61] w-80 max-w-[calc(100vw-1.5rem)] rounded-lg border border-border bg-card p-4 text-card-foreground shadow-xl"
        style={cardPosition(rect)}
      >
        <h3 className="mb-1 font-medium">{step.title}</h3>
        <p className="text-sm text-muted-foreground">{step.content}</p>
        <div className="mt-4 flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">
            {index + 1} / {steps.length}
          </span>
          <div className="flex gap-1.5">
            {!last && (
              <Button type="button" variant="ghost" size="sm" onClick={onClose}>
                Skip
              </Button>
            )}
            {index > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIndex(index - 1)}
              >
                Back
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              onClick={() => (last ? onClose() : setIndex(index + 1))}
            >
              {last ? 'Done' : 'Next'}
            </Button>
          </div>
        </div>
      </div>
    </>
  )
}
