import { ChevronDown, ChevronRight } from 'lucide-react'
import { type ReactNode, useState } from 'react'

/** Side panel section whose heading folds it away, as in Biztro. */
export function PanelSection({
  id,
  title,
  hint,
  children,
}: {
  id?: string
  title: string
  hint?: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(true)
  const Chevron = open ? ChevronDown : ChevronRight

  return (
    <section aria-label={title} data-tour={id} className="space-y-2">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          className="flex w-full items-center justify-between gap-1.5 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground"
          onClick={() => setOpen((current) => !current)}
        >
          {title}
          <Chevron aria-hidden className="size-3.5" />
        </button>
      </h2>
      {open && (
        <>
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
          {children}
        </>
      )}
    </section>
  )
}
