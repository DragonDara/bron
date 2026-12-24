import { ROOT_NODE, useEditor } from '@craftjs/core'
import { Trash2 } from 'lucide-react'
import { useCallback, useContext } from 'react'
import { Button, Input, Select, Textarea } from '@ury/ui'
import type { PublicMenuPayload } from '../payload'
import { BackgroundSetting } from './BackgroundSetting'
import { CoverSetting } from './CoverSetting'
import { blockLabel, DeleteBlockContext, isHeading, isRecord } from './editor-context'
import { PanelHeading } from './EditorSidebar'
import {
  ApplyToAllButton,
  BooleanSetting,
  Field,
  HeadingShapeSetting,
  SettingsGroup,
  TextStyleSettings,
} from './settings-controls'
import { SHARED_STYLE_PROPS } from './style-options'

type PropValue = string | number | boolean | undefined

export function BlockSettingsPanel({ payload }: { payload: PublicMenuPayload }) {
  const { actions, query, selectedId, name, props, enabled, deletable } = useEditor(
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

  const deleteBlock = useContext(DeleteBlockContext)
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
      <section aria-label="Block settings" data-tour="settings" className="space-y-2">
        <PanelHeading title="Settings" />
        <p className="rounded-md border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
          Select a component to edit.
        </p>
      </section>
    )
  }

  const text = (key: string) => (typeof props[key] === 'string' ? props[key] : '')

  const applyToAll = () => {
    const keys = SHARED_STYLE_PROPS[isHeading(name) ? 'HeadingElement' : name]
      ?? SHARED_STYLE_PROPS.TextElement
    for (const [id, node] of Object.entries(query.getState().nodes)) {
      if (id === selectedId || node.data.name !== name) continue
      actions.history.throttle(1000).setProp(id, (next: Record<string, unknown>) => {
        for (const key of keys) {
          if (props[key] === undefined) delete next[key]
          else next[key] = props[key]
        }
      })
    }
  }

  return (
    <section aria-label="Block settings" data-tour="settings" className="space-y-3">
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
            onClick={() => deleteBlock(selectedId)}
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
            <TextStyleSettings
              props={props}
              prefix=""
              defaults={
                isHeading(name)
                  ? { size: 20, weight: 700, align: 'center' }
                  : { size: 16, weight: 400, align: 'left' }
              }
              setProp={setProp}
              alignment
            />
            <ColorSetting
              label="Text color"
              value={props.color}
              onChange={(value) => setProp('color', value, true)}
            />
            <ApplyToAllButton
              label={isHeading(name) ? 'Apply to all headings' : 'Apply to all texts'}
              onClick={applyToAll}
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
            <SettingsGroup title="Category title">
              <TextStyleSettings
                props={props}
                prefix="category"
                defaults={{ size: 20, weight: 700, align: 'center' }}
                setProp={setProp}
                alignment
                casing
              />
              <HeadingShapeSetting
                value={text('categoryHeadingShape') || 'none'}
                onChange={(value) => setProp('categoryHeadingShape', value)}
              />
              <ColorSetting
                label="Heading background"
                value={props.categoryHeadingBgColor}
                onChange={(value) => setProp('categoryHeadingBgColor', value, true)}
              />
              <ColorSetting
                label="Category title color"
                value={props.categoryColor}
                onChange={(value) => setProp('categoryColor', value, true)}
              />
            </SettingsGroup>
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
              label="Dark translucent background"
              checked={props.backgroundMode === 'custom'}
              onChange={(value) => setProp('backgroundMode', value ? 'custom' : 'none')}
            />
          </>
        )}
        {(name === 'CategoryBlock' || name === 'ItemBlock') && (
          <>
            <SettingsGroup title="Product">
              <TextStyleSettings
                props={props}
                prefix="item"
                defaults={{ size: 16, weight: 500 }}
                setProp={setProp}
                casing
              />
            </SettingsGroup>
            <SettingsGroup title="Price">
              <TextStyleSettings
                props={props}
                prefix="price"
                defaults={{ size: 14, weight: 400 }}
                setProp={setProp}
              />
              <ColorSetting
                label="Price color"
                value={props.priceColor}
                onChange={(value) => setProp('priceColor', value, true)}
              />
            </SettingsGroup>
            <BooleanSetting
              label="Show images"
              checked={props.showImage !== false}
              onChange={(value) => setProp('showImage', value)}
            />
            <ApplyToAllButton
              label={
                name === 'CategoryBlock'
                  ? 'Apply to all categories'
                  : 'Apply to all products'
              }
              onClick={applyToAll}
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
        {name === 'MenuSectionBlock' && (
          <>
            <Field label="Section title">
              <Input
                size="sm"
                value={text('title')}
                onChange={(event) => setProp('title', event.target.value, true)}
              />
            </Field>
            <CoverSetting
              value={text('coverImage')}
              onChange={(value) => setProp('coverImage', value)}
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
          <>
            <p className="text-xs text-muted-foreground">
              Shows menu items marked as featured.
            </p>
            <BooleanSetting
              label="Autoplay"
              checked={props.autoPlay !== false}
              onChange={(value) => setProp('autoPlay', value)}
            />
          </>
        )}
        {name === 'NavigatorBlock' && (
          <p className="text-xs text-muted-foreground">
            Links to the categories and headings on the menu.
          </p>
        )}
      </fieldset>
    </section>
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
