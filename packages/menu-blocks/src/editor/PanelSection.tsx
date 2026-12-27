import { ChevronDown, ChevronUp } from 'lucide-react'
import { type ReactNode, useState } from 'react'

/** Side panel section whose heading folds it away, drawn like Biztro's side sections. */
export function PanelSection({
  id,
  title,
  children,
}: {
  id?: string
  title: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(true)
  const Chevron = open ? ChevronUp : ChevronDown

  return (
    <section aria-label={title} data-tour={id} className="-mx-3 text-sm">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          className="flex w-full items-center justify-between border-b border-border px-4 py-2 text-left text-sm font-medium"
          onClick={() => setOpen((current) => !current)}
        >
          {title}
          <Chevron aria-hidden className="size-3.5 text-muted-foreground" />
        </button>
      </h2>
      {open && <div className="flex flex-col gap-y-2 p-4">{children}</div>}
    </section>
  )
}
