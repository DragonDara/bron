import { useEditor } from '@craftjs/core'
import { Mouse } from 'lucide-react'
import { type ReactNode, useCallback } from 'react'
import { Button, Input, Select, Textarea } from '@ury/ui'
import type { PublicMenuPayload } from '../payload'
import { BackgroundSetting } from './BackgroundSetting'
import { CoverSetting } from './CoverSetting'
import { blockLabel, isHeading, isRecord } from './editor-context'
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
  const { actions, query, selectedId, name, props, enabled } = useEditor(
    (state, query) => {
      const candidate = query.getEvent('selected').first()
      const node = candidate ? state.nodes[candidate] : undefined
      return {
        enabled: state.options.enabled,
        selectedId: node ? candidate : undefined,
        name: node?.data.name ?? '',
        props: isRecord(node?.data.props) ? node.data.props : {},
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
      <section
        aria-label="Block settings"
        data-tour="settings"
        className="flex flex-col items-center justify-center gap-2 px-5 py-12 text-center"
      >
        <span className="rounded-full bg-primary/10 p-2 text-primary">
          <Mouse aria-hidden className="size-6" />
        </span>
        <p className="text-sm text-muted-foreground">Select a component to edit.</p>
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
    <section aria-label="Block settings" data-tour="settings">
      <h2 className="sr-only">{blockLabel(name, props, payload)}</h2>
      <fieldset disabled={!enabled} className="disabled:opacity-60">
        {(name === 'HeadingElement' ||
          name === 'Heading' ||
          name === 'TextElement' ||
          name === 'Text') && (
          <>
            <SettingsGroup title="Text">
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
            </SettingsGroup>
            <ApplyToAll>
              <ApplyToAllButton
                label={isHeading(name) ? 'Apply to all headings' : 'Apply to all texts'}
                onClick={applyToAll}
              />
            </ApplyToAll>
          </>
        )}
        {name === 'CategoryBlock' && (
          <SettingsGroup title="Category">
            <TextStyleSettings
              props={props}
              prefix="category"
              defaults={{ size: 20, weight: 700, align: 'center' }}
              setProp={setProp}
              alignment
              casing
            />
            <ColorSetting
              label="Heading background"
              value={props.categoryHeadingBgColor}
              onChange={(value) => setProp('categoryHeadingBgColor', value, true)}
            />
            <HeadingShapeSetting
              value={text('categoryHeadingShape') || 'none'}
              onChange={(value) => setProp('categoryHeadingShape', value)}
            />
          </SettingsGroup>
        )}
        {name === 'ItemBlock' && (
          <SettingsGroup title="General">
            <Field label="Background">
              <Select
                size="sm"
                value={props.backgroundMode === 'custom' ? 'custom' : 'none'}
                onChange={(event) => setProp('backgroundMode', event.target.value)}
              >
                <option value="none">None</option>
                <option value="custom">Custom</option>
              </Select>
            </Field>
          </SettingsGroup>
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
              <BooleanSetting
                label="Show description"
                checked={props.showDescription !== false}
                onChange={(value) => setProp('showDescription', value)}
              />
            </SettingsGroup>
            <SettingsGroup title="Price">
              <TextStyleSettings
                props={props}
                prefix="price"
                defaults={{ size: 14, weight: 400 }}
                setProp={setProp}
              />
            </SettingsGroup>
            <SettingsGroup title="Product image">
              <BooleanSetting
                label="Show"
                checked={props.showImage !== false}
                onChange={(value) => setProp('showImage', value)}
              />
            </SettingsGroup>
            <ApplyToAll>
              <ApplyToAllButton
                label={
                  name === 'CategoryBlock'
                    ? 'Apply to all categories'
                    : 'Apply to all products'
                }
                onClick={applyToAll}
              />
            </ApplyToAll>
          </>
        )}
        {name === 'HeaderBlock' && (
          <>
            <SettingsGroup title="Images">
              <BooleanSetting
                label="Logo"
                checked={props.showLogo === true}
                onChange={(value) => setProp('showLogo', value)}
              />
              <BooleanSetting
                label="Cover"
                checked={props.showBanner === true}
                onChange={(value) => setProp('showBanner', value)}
              />
            </SettingsGroup>
            <SettingsGroup title="Business">
              <BooleanSetting
                label="Business info"
                checked={props.showAddress === true}
                onChange={(value) => setProp('showAddress', value)}
              />
              <BooleanSetting
                label="Social media"
                checked={props.showSocialMedia === true}
                onChange={(value) => setProp('showSocialMedia', value)}
              />
            </SettingsGroup>
          </>
        )}
        {name === 'MenuSectionBlock' && (
          <SettingsGroup title="Menu section">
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
          </SettingsGroup>
        )}
        {name === 'ContainerBlock' && (
          <SettingsGroup title="Site">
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
          </SettingsGroup>
        )}
        {name === 'FeaturedBlock' && (
          <SettingsGroup title="General">
            <BooleanSetting
              label="Autoplay"
              checked={props.autoPlay !== false}
              onChange={(value) => setProp('autoPlay', value)}
            />
            <p className="text-xs text-muted-foreground">
              Shows menu items marked as featured.
            </p>
          </SettingsGroup>
        )}
      </fieldset>
    </section>
  )
}

function ApplyToAll({ children }: { children: ReactNode }) {
  return <div className="py-3">{children}</div>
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
