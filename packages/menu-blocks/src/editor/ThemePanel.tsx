import { ROOT_NODE, useEditor } from '@craftjs/core'
import { ChevronDown, ChevronUp, Palette, Sparkles, Type } from 'lucide-react'
import {
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  useState,
} from 'react'
import { Button, Input, cn } from '@ury/ui'
import { menuPhoto } from '../backgrounds'
import { useMenuFonts } from '../fonts'
import type { PublicMenuPayload } from '../payload'
import { toHexColor } from './BlockSettingsPanel'
import { PanelHeading } from './EditorSidebar'
import { useClearThemeOverrides } from './editor-hooks'
import type {
  MenuEditorProps,
  PublicMenuEditorTheme,
  PublicMenuEditorThemeInput,
} from './MenuEditor'
import { applyColors, extractImageColors, invertPalette } from './palette'
import { MENU_DESIGN_PRESETS, MENU_PHOTO_PRESETS } from './presets'

type ThemeType = PublicMenuEditorTheme['type']
type Preset = { name: string; font: string; color: string; background?: string }

const FONT_FIELDS = [
  { key: 'fontDisplay', label: 'Heading font' },
  { key: 'fontText', label: 'Body font' },
] as const

const COLOR_FIELDS = [
  { key: 'surfaceColor', label: 'Background' },
  { key: 'brandColor', label: 'Brand' },
  { key: 'accentColor', label: 'Accent' },
  { key: 'textColor', label: 'Text' },
  { key: 'mutedColor', label: 'Muted text' },
] as const

const DEFAULT_THEME_VALUES: Record<ThemeType, Record<string, string>> = {
  FONT: { fontDisplay: 'Inter', fontText: 'Inter' },
  COLOR: {
    surfaceColor: '#ffffff',
    brandColor: '#111111',
    accentColor: '#3b82f6',
    textColor: '#111111',
    mutedColor: '#666666',
  },
}

type ThemeForm = {
  id: string | null
  name: string
  type: ThemeType
  value: Record<string, string>
}

export function ThemePanel({
  payload,
  themes,
  fontTheme,
  colorTheme,
  onChange,
  onSaveTheme,
  onDeleteTheme,
}: {
  payload: PublicMenuPayload
  themes: PublicMenuEditorTheme[]
  fontTheme: string | null
  colorTheme: string | null
  onChange: MenuEditorProps['onThemeChange']
  onSaveTheme?: MenuEditorProps['onSaveTheme']
  onDeleteTheme?: MenuEditorProps['onDeleteTheme']
}) {
  const [form, setForm] = useState<ThemeForm | null>(null)
  const [busy, setBusy] = useState(false)
  const { actions, enabled, background } = useEditor((state) => {
    const value = state.nodes[ROOT_NODE]?.data.props.backgroundImage as unknown
    return {
      enabled: state.options.enabled,
      background: typeof value === 'string' && value ? value : 'none',
    }
  })
  const clearOverrides = useClearThemeOverrides()

  const selectTheme = (type: ThemeType, name: string | null) => {
    clearOverrides(type)
    onChange(type, name)
  }

  const applyPreset = (preset: Preset) => {
    selectTheme('FONT', preset.font)
    selectTheme('COLOR', preset.color)
    actions.history.ignore().setProp(ROOT_NODE, (props: Record<string, unknown>) => {
      props.backgroundImage = preset.background ?? 'none'
    })
  }

  const openForm = (type: ThemeType, theme?: PublicMenuEditorTheme) => {
    const base =
      theme ?? findTheme(themes, type, type === 'FONT' ? fontTheme : colorTheme)
    const value = {
      ...DEFAULT_THEME_VALUES[type],
      ...asStringRecord(base?.value),
    }
    setForm(
      theme?.editable
        ? { id: theme.id, name: theme.name, type, value }
        : { id: null, name: '', type, value },
    )
  }

  const saveTheme = async () => {
    if (!onSaveTheme || !form || !form.name.trim()) return
    setBusy(true)
    try {
      const input: PublicMenuEditorThemeInput = {
        id: form.id ?? undefined,
        name: form.name,
        type: form.type,
        value: form.value,
      }
      if (await onSaveTheme(input)) setForm(null)
    } finally {
      setBusy(false)
    }
  }

  const deleteTheme = async (theme: PublicMenuEditorTheme) => {
    if (!theme.editable || !onDeleteTheme) return
    if (!window.confirm(`Delete theme "${theme.name}"?`)) return
    setBusy(true)
    try {
      if ((await onDeleteTheme(theme.id)) && form?.id === theme.id) setForm(null)
    } finally {
      setBusy(false)
    }
  }

  const sectionProps = {
    themes,
    busy,
    onDelete: onDeleteTheme
      ? (theme: PublicMenuEditorTheme) => void deleteTheme(theme)
      : undefined,
  }

  return (
    <section aria-label="Themes" className="space-y-3">
      <PanelHeading title="Themes" />
      <fieldset disabled={!enabled} className="space-y-3 disabled:opacity-60">
        <PresetPicker
          themes={themes}
          fontTheme={fontTheme}
          colorTheme={colorTheme}
          background={background}
          onApply={applyPreset}
        />
        <ThemeTypeSection
          {...sectionProps}
          type="FONT"
          title="Typography"
          icon={<Type aria-hidden className="size-3.5" />}
          selected={fontTheme}
          onSelect={(value) => selectTheme('FONT', value)}
          onCustomize={onSaveTheme ? () => openForm('FONT') : undefined}
          customizeLabel="New font theme"
          onEdit={(theme) => openForm('FONT', theme)}
        />
        <ThemeTypeSection
          {...sectionProps}
          type="COLOR"
          title="Colors"
          icon={<Palette aria-hidden className="size-3.5" />}
          selected={colorTheme}
          onSelect={(value) => selectTheme('COLOR', value)}
          onCustomize={onSaveTheme ? () => openForm('COLOR') : undefined}
          customizeLabel="Customize colors"
          onEdit={(theme) => openForm('COLOR', theme)}
        />
      </fieldset>

      {form && onSaveTheme && (
        <div
          role="group"
          aria-label="Theme editor"
          className="space-y-2 rounded-md border border-border bg-background p-3"
        >
          <h3 className="text-sm font-semibold">
            {form.type === 'FONT' ? 'Font theme' : 'Color theme'}
          </h3>
          <label className="block space-y-1 text-sm">
            <span className="text-xs font-medium text-muted-foreground">Theme name</span>
            <Input
              size="sm"
              value={form.name}
              disabled={Boolean(form.id)}
              onChange={(event) =>
                setForm((current) =>
                  current ? { ...current, name: event.target.value } : current,
                )
              }
            />
          </label>
          {form.type === 'FONT' ? (
            FONT_FIELDS.map(({ key, label }) => (
              <label key={key} className="block space-y-1 text-sm">
                <span className="text-xs font-medium text-muted-foreground">{label}</span>
                <Input
                  size="sm"
                  value={form.value[key] ?? ''}
                  onChange={(event) => setFormValue(setForm, key, event.target.value)}
                />
              </label>
            ))
          ) : (
            <ColorFields payload={payload} form={form} setForm={setForm} />
          )}
          <ThemePreview form={form} payload={payload} />
          <div className="flex gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              disabled={busy || !form.name.trim()}
              onClick={() => void saveTheme()}
            >
              {busy ? 'Saving…' : 'Save theme'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => setForm(null)}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}

function Disclosure({
  label,
  value,
  icon,
  children,
}: {
  label: string
  value: string
  icon: ReactNode
  children: (close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  const Chevron = open ? ChevronUp : ChevronDown

  return (
    <div className="space-y-1">
      <button
        type="button"
        aria-expanded={open}
        aria-label={`${label}: ${value}`}
        className="flex w-full items-center gap-1.5 rounded-md border border-input bg-background px-2 py-1.5 text-left text-sm hover:bg-muted"
        onClick={() => setOpen((current) => !current)}
      >
        {icon}
        <span className="shrink-0 text-xs font-medium text-muted-foreground">{label}</span>
        <span className="min-w-0 flex-1 truncate">{value}</span>
        <Chevron aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </button>
      {open && children(() => setOpen(false))}
    </div>
  )
}

function PresetPicker({
  themes,
  fontTheme,
  colorTheme,
  background,
  onApply,
}: {
  themes: PublicMenuEditorTheme[]
  fontTheme: string | null
  colorTheme: string | null
  background: string
  onApply: (preset: Preset) => void
}) {
  const [photos, setPhotos] = useState(false)
  const available = (list: Preset[]) =>
    list.flatMap((preset) => {
      const font = findTheme(themes, 'FONT', preset.font)
      const color = findTheme(themes, 'COLOR', preset.color)
      return font && color
        ? [{ preset, font: asStringRecord(font.value), color: asStringRecord(color.value) }]
        : []
    })
  const colorPresets = available(MENU_DESIGN_PRESETS)
  const photoPresets = available(MENU_PHOTO_PRESETS)
  if (colorPresets.length + photoPresets.length === 0) return null
  const active = [...colorPresets, ...photoPresets].find(
    ({ preset }) =>
      preset.font === fontTheme &&
      preset.color === colorTheme &&
      (preset.background ?? 'none') === background,
  )

  return (
    <Disclosure
      label="Preset"
      value={active?.preset.name ?? 'Choose'}
      icon={<Sparkles aria-hidden className="size-3.5 text-muted-foreground" />}
    >
      {() => (
        <div className="space-y-1.5">
          <div role="tablist" aria-label="Preset type" className="grid grid-cols-2 gap-1">
            {[false, true].map((withPhotos) => (
              <button
                key={String(withPhotos)}
                type="button"
                role="tab"
                aria-selected={photos === withPhotos}
                className={cn(
                  'rounded-md border px-2 py-1 text-xs',
                  photos === withPhotos ? 'border-primary bg-muted font-medium' : 'border-border',
                )}
                onClick={() => setPhotos(withPhotos)}
              >
                {withPhotos ? 'With photo' : 'Colors only'}
              </button>
            ))}
          </div>
          <PresetGrid
            key={String(photos)}
            presets={photos ? photoPresets : colorPresets}
            activeName={active?.preset.name}
            onApply={onApply}
          />
        </div>
      )}
    </Disclosure>
  )
}

function PresetGrid({
  presets,
  activeName,
  onApply,
}: {
  presets: Array<{
    preset: Preset
    font: Record<string, string>
    color: Record<string, string>
  }>
  activeName: string | undefined
  onApply: (preset: Preset) => void
}) {
  useMenuFonts(presets.map(({ preset, font }) => font.fontDisplay ?? preset.font))

  return (
    <div
      role="radiogroup"
      aria-label="Design presets"
      className="grid max-h-72 grid-cols-2 gap-1.5 overflow-y-auto pr-0.5"
    >
      {presets.map(({ preset, font, color }) => {
        const photo = menuPhoto(preset.background)
        return (
          <button
            key={preset.name}
            type="button"
            role="radio"
            aria-checked={activeName === preset.name}
            className={cn(
              'relative overflow-hidden rounded-md border p-2 text-left',
              activeName === preset.name
                ? 'border-primary ring-1 ring-primary'
                : 'border-border',
              photo && 'h-20',
            )}
            style={{
              backgroundColor: toHexColor(color.surfaceColor),
              color: toHexColor(color.textColor),
            }}
            onClick={() => onApply(preset)}
          >
            {photo && (
              <img
                src={photo.thumbnail}
                alt=""
                loading="lazy"
                className="absolute inset-0 size-full object-cover opacity-50"
              />
            )}
            <span
              className="relative block truncate text-sm font-bold"
              style={{ fontFamily: `"${font.fontDisplay}"` }}
            >
              {preset.name}
            </span>
            <span className="relative">
              <Swatches value={color} />
            </span>
          </button>
        )
      })}
    </div>
  )
}

function ThemeTypeSection({
  type,
  title,
  icon,
  themes,
  selected,
  onSelect,
  onCustomize,
  customizeLabel,
  onEdit,
  onDelete,
  busy,
}: {
  type: ThemeType
  title: string
  icon: ReactNode
  themes: PublicMenuEditorTheme[]
  selected: string | null
  onSelect: (value: string | null) => void
  onCustomize?: () => void
  customizeLabel: string
  onEdit: (theme: PublicMenuEditorTheme) => void
  onDelete?: (theme: PublicMenuEditorTheme) => void
  busy: boolean
}) {
  const ofType = themes.filter((theme) => theme.type === type)
  const editable = ofType.filter((theme) => theme.editable)
  const current = findTheme(themes, type, selected)

  return (
    <div className="space-y-2">
      <Disclosure label={title} value={selected ?? 'Default'} icon={icon}>
        {(close) => (
          <ThemeList
            type={type}
            label={title}
            themes={ofType}
            selected={selected}
            onSelect={(value) => {
              onSelect(value)
              close()
            }}
          />
        )}
      </Disclosure>
      {type === 'COLOR' && current && <Swatches value={asStringRecord(current.value)} />}
      {onCustomize && (
        <Button type="button" size="xs" variant="outline" onClick={onCustomize}>
          {customizeLabel}
        </Button>
      )}
      {editable.length > 0 && (
        <ul className="space-y-1">
          {editable.map((theme) => (
            <li
              key={theme.id}
              className="flex items-center justify-between gap-2 text-xs"
            >
              <span className="truncate" translate="no">
                {theme.name}
              </span>
              <span className="flex shrink-0 gap-1">
                <Button type="button" size="xs" variant="ghost" onClick={() => onEdit(theme)}>
                  Edit
                </Button>
                {onDelete && (
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    disabled={busy || selected === theme.name}
                    onClick={() => onDelete(theme)}
                  >
                    Delete
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function ThemeList({
  type,
  label,
  themes,
  selected,
  onSelect,
}: {
  type: ThemeType
  label: string
  themes: PublicMenuEditorTheme[]
  selected: string | null
  onSelect: (value: string | null) => void
}) {
  const values = themes.map((theme) => asStringRecord(theme.value))
  useMenuFonts(
    type === 'FONT'
      ? values.flatMap((value) => [value.fontDisplay, value.fontText]).filter(Boolean)
      : [],
  )

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="max-h-64 space-y-1 overflow-y-auto rounded-md border border-border bg-background p-1"
    >
      <ThemeOption checked={selected === null} onClick={() => onSelect(null)}>
        Default
      </ThemeOption>
      {themes.map((theme, index) => {
        const value = values[index]
        return (
          <ThemeOption
            key={theme.name}
            checked={selected === theme.name}
            onClick={() => onSelect(theme.name)}
          >
            <span className="block" translate="no">
              {theme.name}
            </span>
            {type === 'FONT' ? (
              <span className="block truncate text-xs text-muted-foreground" translate="no">
                <span style={{ fontFamily: `"${value.fontDisplay}"` }}>
                  {value.fontDisplay}
                </span>
                {' · '}
                <span style={{ fontFamily: `"${value.fontText}"` }}>{value.fontText}</span>
              </span>
            ) : (
              <Swatches value={value} />
            )}
          </ThemeOption>
        )
      })}
    </div>
  )
}

function ThemeOption({
  checked,
  onClick,
  children,
}: {
  checked: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      className={cn(
        'block w-full rounded px-2 py-1 text-left text-sm hover:bg-muted',
        checked && 'bg-muted font-medium',
      )}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

function Swatches({ value }: { value: Record<string, string> }) {
  return (
    <span className="mt-1 flex gap-1" aria-hidden>
      {COLOR_FIELDS.map(({ key }) => {
        const color = toHexColor(value[key])
        return color ? (
          <span
            key={key}
            className="size-4 rounded-full border border-border"
            style={{ backgroundColor: color }}
          />
        ) : null
      })}
    </span>
  )
}

function ColorFields({
  payload,
  form,
  setForm,
}: {
  payload: PublicMenuPayload
  form: ThemeForm
  setForm: Dispatch<SetStateAction<ThemeForm | null>>
}) {
  const [extracting, setExtracting] = useState(false)
  const [error, setError] = useState('')
  const logo = payload.restaurant.logo

  const fromLogo = async () => {
    if (!logo) return
    setExtracting(true)
    setError('')
    try {
      const colors = await extractImageColors(logo)
      setForm((current) =>
        current ? { ...current, value: applyColors(current.value, colors) } : current,
      )
    } catch {
      setError('Could not read colors from the logo.')
    } finally {
      setExtracting(false)
    }
  }

  return (
    <>
      {COLOR_FIELDS.map(({ key, label }) => (
        <label key={key} className="flex items-center gap-2 text-sm">
          <Input
            type="color"
            size="sm"
            className="h-8 w-10 shrink-0 cursor-pointer p-0.5"
            value={toHexColor(form.value[key]) ?? '#000000'}
            onChange={(event) => setFormValue(setForm, key, event.target.value)}
          />
          <span className="text-xs">{label}</span>
        </label>
      ))}
      <div className="flex flex-wrap gap-2">
        {logo && (
          <Button
            type="button"
            size="xs"
            variant="outline"
            disabled={extracting}
            onClick={() => void fromLogo()}
          >
            Colors from logo
          </Button>
        )}
        <Button
          type="button"
          size="xs"
          variant="outline"
          onClick={() =>
            setForm((current) =>
              current ? { ...current, value: invertPalette(current.value) } : current,
            )
          }
        >
          Invert
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </>
  )
}

function ThemePreview({
  form,
  payload,
}: {
  form: ThemeForm
  payload: PublicMenuPayload
}) {
  const value = form.value
  useMenuFonts(
    form.type === 'FONT'
      ? [value.fontDisplay, value.fontText].filter((font) => (font ?? '').length > 2)
      : [],
  )
  const item = payload.catalog.items[0]
  const course = payload.catalog.courses.find((entry) => entry.name === item?.course)
  const color = (key: string) =>
    form.type === 'COLOR' ? toHexColor(value[key]) : undefined
  const font = (key: string) =>
    form.type === 'FONT' && value[key] ? `"${value[key]}"` : undefined

  return (
    <div
      role="img"
      aria-label="Theme preview"
      className="space-y-1 rounded-md border border-border p-3 text-center"
      translate="no"
      style={{
        backgroundColor: color('surfaceColor'),
        color: color('textColor'),
        fontFamily: font('fontText'),
      }}
    >
      <p
        className="text-base font-bold"
        style={{ color: color('brandColor'), fontFamily: font('fontDisplay') }}
      >
        {payload.restaurant.name}
      </p>
      <p
        className="text-sm font-bold"
        style={{ color: color('accentColor'), fontFamily: font('fontDisplay') }}
      >
        {course?.course ?? 'Menu'}
      </p>
      <p className="flex justify-between text-sm">
        <span style={{ fontFamily: font('fontDisplay') }}>{item?.name ?? 'Product'}</span>
        <span>{item?.price ?? 99}</span>
      </p>
      <p className="text-xs" style={{ color: color('mutedColor') }}>
        {item?.description ?? 'Description'}
      </p>
    </div>
  )
}

function findTheme(
  themes: PublicMenuEditorTheme[],
  type: ThemeType,
  name: string | null,
): PublicMenuEditorTheme | undefined {
  return themes.find((theme) => theme.type === type && theme.name === name)
}

function setFormValue(
  setForm: Dispatch<SetStateAction<ThemeForm | null>>,
  key: string,
  value: string,
) {
  setForm((current) =>
    current ? { ...current, value: { ...current.value, [key]: value } } : current,
  )
}

function asStringRecord(value: unknown): Record<string, string> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {}
  }
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string',
    ),
  )
}
