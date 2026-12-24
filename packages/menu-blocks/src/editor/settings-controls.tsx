import { type ReactNode } from 'react'
import { Button, Checkbox, Select } from '@ury/ui'
import { HEADING_SHAPES } from '../MenuRenderer'
import { FONT_SIZE_OPTIONS, FONT_WEIGHT_OPTIONS } from './style-options'

export type SetProp = (
  key: string,
  value: string | number | boolean | undefined,
  throttle?: boolean,
) => void

export function SettingsGroup({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <details open className="rounded-md border border-border bg-background">
      <summary className="cursor-pointer select-none px-2 py-1.5 text-xs font-semibold">
        {title}
      </summary>
      <div className="space-y-2 border-t border-border p-2">{children}</div>
    </details>
  )
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1 text-sm">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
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
    <label className="flex items-center gap-2 text-sm">
      <Checkbox
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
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
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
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
        <Field label="Weight">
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
      </div>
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
        <Field label="Letter case">
          <Select
            size="sm"
            value={text('TextTransform', 'none')}
            onChange={(event) => setProp(key('TextTransform'), event.target.value)}
          >
            <option value="none">As typed</option>
            <option value="uppercase">Uppercase</option>
          </Select>
        </Field>
      )}
    </div>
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
    <Button type="button" size="sm" variant="outline" className="w-full" onClick={onClick}>
      {label}
    </Button>
  )
}
