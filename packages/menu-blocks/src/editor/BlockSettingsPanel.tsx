import { ROOT_NODE, useEditor } from '@craftjs/core'
import { Trash2 } from 'lucide-react'
import { type ReactNode, useCallback } from 'react'
import { Button, Checkbox, Input, Select, Textarea } from '@ury/ui'
import type { PublicMenuPayload } from '../payload'
import { BackgroundSetting } from './BackgroundSetting'
import { blockLabel, isRecord } from './editor-context'
import { PanelHeading } from './EditorSidebar'

type PropValue = string | boolean | undefined

export function BlockSettingsPanel({ payload }: { payload: PublicMenuPayload }) {
  const { actions, selectedId, name, props, enabled, deletable } = useEditor(
    (state, query) => {
      const candidate = query.getEvent('selected').first()
      const node = candidate ? state.nodes[candidate] : undefined
      return {
        enabled: state.options.enabled,
        selectedId: node ? candidate : undefined,
        name: node?.data.name ?? '',
        props: isRecord(node?.data.props) ? node.data.props : {},
        deletable:
          node !== undefined && candidate !== ROOT_NODE
            ? query.node(candidate).isDeletable()
            : false,
      }
    },
  )

  const setProp = useCallback(
    (key: string, value: PropValue, throttle = false) => {
      if (!selectedId) return
      const update = (current: Record<string, unknown>) => {
        if (value === undefined) delete current[key]
        else current[key] = value
      }
      if (throttle) actions.history.throttle(500).setProp(selectedId, update)
      else actions.setProp(selectedId, update)
    },
    [actions, selectedId],
  )

  if (!selectedId) {
    return (
      <section aria-label="Block settings" className="space-y-2">
        <PanelHeading title="Settings" />
        <p className="rounded-md border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
          Select a component to edit.
        </p>
      </section>
    )
  }

  const text = (key: string) => (typeof props[key] === 'string' ? props[key] : '')

  return (
    <section aria-label="Block settings" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="min-w-0 truncate text-sm font-semibold">
          <span className="text-muted-foreground">Settings: </span>
          {blockLabel(name, props, payload)}
        </h2>
        {deletable && (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-7 shrink-0 text-destructive"
            disabled={!enabled}
            onClick={() => actions.delete(selectedId)}
          >
            <Trash2 aria-hidden className="size-4" />
            <span className="sr-only">Delete block</span>
          </Button>
        )}
      </div>
      <fieldset disabled={!enabled} className="space-y-3 disabled:opacity-60">
        {(name === 'HeadingElement' ||
          name === 'Heading' ||
          name === 'TextElement' ||
          name === 'Text') && (
          <>
            <Field label="Text">
              <Textarea
                rows={3}
                value={text('text')}
                onChange={(event) => setProp('text', event.target.value, true)}
              />
            </Field>
            <AlignmentSetting
              value={text('textAlign')}
              onChange={(value) => setProp('textAlign', value)}
            />
            <ColorSetting
              label="Text color"
              value={props.color}
              onChange={(value) => setProp('color', value, true)}
            />
          </>
        )}
        {name === 'CategoryBlock' && (
          <>
            <Field label="Category">
              <Select
                size="sm"
                value={text('course')}
                onChange={(event) => setProp('course', event.target.value)}
              >
                <option value="">—</option>
                {payload.catalog.courses.map((course) => (
                  <option key={course.name} value={course.name}>
                    {course.course}
                  </option>
                ))}
              </Select>
            </Field>
            <BooleanSetting
              label="Show images"
              checked={props.showImage !== false}
              onChange={(value) => setProp('showImage', value)}
            />
            <ColorSetting
              label="Category title color"
              value={props.categoryColor}
              onChange={(value) => setProp('categoryColor', value, true)}
            />
            <ColorSetting
              label="Price color"
              value={props.priceColor}
              onChange={(value) => setProp('priceColor', value, true)}
            />
          </>
        )}
        {name === 'ItemBlock' && (
          <>
            <Field label="Item">
              <Select
                size="sm"
                value={text('item_code')}
                onChange={(event) => setProp('item_code', event.target.value)}
              >
                <option value="">—</option>
                {payload.catalog.items.map((item) => (
                  <option key={item.item_code} value={item.item_code}>
                    {item.name}
                  </option>
                ))}
              </Select>
            </Field>
            <BooleanSetting
              label="Show images"
              checked={props.showImage !== false}
              onChange={(value) => setProp('showImage', value)}
            />
          </>
        )}
        {name === 'HeaderBlock' && (
          <>
            <BooleanSetting
              label="Show logo"
              checked={props.showLogo === true}
              onChange={(value) => setProp('showLogo', value)}
            />
            <BooleanSetting
              label="Show banner"
              checked={props.showBanner === true}
              onChange={(value) => setProp('showBanner', value)}
            />
            <BooleanSetting
              label="Show address"
              checked={props.showAddress === true}
              onChange={(value) => setProp('showAddress', value)}
            />
            <BooleanSetting
              label="Show social media"
              checked={props.showSocialMedia === true}
              onChange={(value) => setProp('showSocialMedia', value)}
            />
            <ColorSetting
              label="Accent color"
              value={props.accentColor ?? props.color}
              onChange={(value) => {
                setProp('accentColor', value, true)
                setProp('color', value, true)
              }}
            />
            <ColorSetting
              label="Background color"
              value={props.backgroundColor}
              onChange={(value) => setProp('backgroundColor', value, true)}
            />
          </>
        )}
        {name === 'ContainerBlock' && (
          <>
            <BackgroundSetting
              value={props.backgroundImage}
              onChange={(value) => setProp('backgroundImage', value)}
            />
            <ColorSetting
              label="Background color"
              value={props.backgroundColor}
              onChange={(value) => setProp('backgroundColor', value, true)}
            />
            <ColorSetting
              label="Text color"
              value={props.color}
              onChange={(value) => setProp('color', value, true)}
            />
          </>
        )}
        {name === 'FeaturedBlock' && (
          <p className="text-xs text-muted-foreground">
            Shows menu items marked as featured.
          </p>
        )}
        {name === 'NavigatorBlock' && (
          <p className="text-xs text-muted-foreground">
            Shows links to every category that has items.
          </p>
        )}
      </fieldset>
    </section>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1 text-sm">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  )
}

function AlignmentSetting({
  value,
  onChange,
}: {
  value: string
  onChange: (value: string | undefined) => void
}) {
  return (
    <Field label="Alignment">
      <Select
        size="sm"
        value={value}
        onChange={(event) => onChange(event.target.value || undefined)}
      >
        <option value="">Default</option>
        <option value="left">Left</option>
        <option value="center">Center</option>
        <option value="right">Right</option>
      </Select>
    </Field>
  )
}

function BooleanSetting({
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

export function ColorSetting({
  label,
  value,
  onChange,
}: {
  label: string
  value: unknown
  onChange: (value: string | undefined) => void
}) {
  const hex = toHexColor(value)
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <label className="flex min-w-0 flex-1 items-center gap-2">
        <Input
          type="color"
          size="sm"
          className="h-8 w-10 shrink-0 cursor-pointer p-0.5"
          value={hex ?? '#000000'}
          onChange={(event) => onChange(event.target.value)}
        />
        <span className="truncate text-xs">{label}</span>
      </label>
      {hex && (
        <Button
          type="button"
          size="xs"
          variant="ghost"
          onClick={() => onChange(undefined)}
        >
          Reset
        </Button>
      )}
    </div>
  )
}

/** Normalizes stored Craft colors (hex or `{r,g,b}`) for `<input type=color>`. */
export function toHexColor(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const match = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(value.trim())
    if (!match) return undefined
    const digits = match[1]
    return digits.length === 3
      ? `#${digits
          .split('')
          .map((digit) => digit + digit)
          .join('')}`.toLowerCase()
      : `#${digits}`.toLowerCase()
  }
  if (
    isRecord(value) &&
    typeof value.r === 'number' &&
    typeof value.g === 'number' &&
    typeof value.b === 'number'
  ) {
    return `#${[value.r, value.g, value.b]
      .map((channel) =>
        Math.max(0, Math.min(255, Math.round(channel)))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')}`
  }
  return undefined
}
