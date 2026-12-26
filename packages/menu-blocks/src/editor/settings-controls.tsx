import { type ReactNode, useState } from 'react'
import { CaseSensitive, CaseUpper, ChevronDown, ChevronUp, Paintbrush } from 'lucide-react'
import { Button, cn, Select, Switch } from '@ury/ui'
import { HEADING_SHAPES } from '../MenuRenderer'
import { FONT_SIZE_OPTIONS, FONT_WEIGHT_OPTIONS } from './style-options'

export type SetProp = (
  key: string,
  value: string | number | boolean | undefined,
  throttle?: boolean,
) => void

/** Folding settings section, drawn like Biztro's side sections. */
export function SettingsGroup({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(true)
  const Chevron = open ? ChevronUp : ChevronDown
  return (
    <div className="-mx-3 text-sm">
      <button
        type="button"
        aria-expanded={open}
        className="flex w-full items-center justify-between border-b border-border px-4 py-2 text-left"
        onClick={() => setOpen((current) => !current)}
      >
        <span className="text-sm font-medium">{title}</span>
        <Chevron aria-hidden className="size-3.5 text-muted-foreground" />
      </button>
      {open && <div className="flex flex-col gap-y-2 p-4">{children}</div>}
    </div>
  )
}

/** A labelled row: small label on the left, control on the right. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid grid-cols-3 items-center gap-2">
      <span className="text-xs font-medium">{label}</span>
      <span className="col-span-2 flex items-center">{children}</span>
    </label>
  )
}

export function BooleanSetting({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <div className="grid grid-cols-3 items-center gap-2">
      <span className="text-xs font-medium">{label}</span>
      <span className="col-span-2 flex items-center">
        <Switch aria-label={label} checked={checked} onCheckedChange={onChange} />
      </span>
    </div>
  )
}

export function TextStyleSettings({
  props,
  prefix,
  defaults,
  setProp,
  alignment = false,
  casing = false,
}: {
  props: Record<string, unknown>
  /** '' for heading/text blocks, else 'category', 'item' or 'price'. */
  prefix: string
  defaults: { size: number; weight: number; align?: string }
  setProp: SetProp
  alignment?: boolean
  casing?: boolean
}) {
  const key = (name: string) =>
    prefix ? `${prefix}${name}` : `${name[0].toLowerCase()}${name.slice(1)}`
  const number = (name: string, fallback: number) => {
    const value = Number(props[key(name)])
    return Number.isFinite(value) && value > 0 ? value : fallback
  }
  const text = (name: string, fallback: string) => {
    const value = props[key(name)]
    return typeof value === 'string' && value ? value : fallback
  }

  return (
    <>
      <Field label="Size">
        <Select
          size="sm"
          value={String(number('FontSize', defaults.size))}
          onChange={(event) => setProp(key('FontSize'), Number(event.target.value))}
        >
          {FONT_SIZE_OPTIONS.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Style">
        <Select
          size="sm"
          value={String(number('FontWeight', defaults.weight))}
          onChange={(event) =>
            setProp(key('FontWeight'), Number(event.target.value))
          }
        >
          {FONT_WEIGHT_OPTIONS.map((weight) => (
            <option key={weight.value} value={weight.value}>
              {weight.label}
            </option>
          ))}
        </Select>
      </Field>
      {alignment && (
        <Field label="Alignment">
          <Select
            size="sm"
            value={text('TextAlign', defaults.align ?? 'left')}
            onChange={(event) => setProp(key('TextAlign'), event.target.value)}
          >
            <option value="left">Left</option>
            <option value="center">Center</option>
            <option value="right">Right</option>
          </Select>
        </Field>
      )}
      {casing && (
        <div className="grid grid-cols-3 items-center gap-2">
          <span className="text-xs font-medium">Letter case</span>
          <span
            role="radiogroup"
            aria-label="Letter case"
            className="col-span-2 inline-flex w-fit rounded-md bg-muted p-0.5"
          >
            {(
              [
                { value: 'none', label: 'As typed', icon: CaseSensitive },
                { value: 'uppercase', label: 'Uppercase', icon: CaseUpper },
              ] as const
            ).map(({ value, label, icon: Icon }) => {
              const selected = text('TextTransform', 'none') === value
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={label}
                  title={label}
                  className={cn(
                    'flex h-7 w-9 items-center justify-center rounded text-muted-foreground',
                    selected && 'bg-background text-foreground shadow-sm',
                  )}
                  onClick={() => setProp(key('TextTransform'), value)}
                >
                  <Icon aria-hidden className="size-3.5" />
                </button>
              )
            })}
          </span>
        </div>
      )}
    </>
  )
}

export function HeadingShapeSetting({
  value,
  onChange,
}: {
  value: string
  onChange: (value: string) => void
}) {
  return (
    <Field label="Heading shape">
      <Select size="sm" value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="none">None</option>
        {HEADING_SHAPES.map((shape) => (
          <option key={shape} value={shape}>
            {shape[0].toUpperCase() + shape.slice(1)}
          </option>
        ))}
      </Select>
    </Field>
  )
}

export function ApplyToAllButton({
  label,
  onClick,
}: {
  label: string
  onClick: () => void
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      className="w-full gap-1.5 text-xs"
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <Paintbrush aria-hidden className="size-3.5" />
      Apply to all
    </Button>
  )
}
