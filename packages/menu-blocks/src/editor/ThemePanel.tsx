import { Palette, Type } from 'lucide-react'
import {
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  useState,
} from 'react'
import { Button, Input, Select } from '@ury/ui'
import { PanelHeading } from './EditorSidebar'
import { toHexColor } from './BlockSettingsPanel'
import type {
  MenuEditorProps,
  PublicMenuEditorTheme,
  PublicMenuEditorThemeInput,
} from './MenuEditor'

type ThemeType = PublicMenuEditorTheme['type']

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
  themes,
  fontTheme,
  colorTheme,
  onChange,
  onSaveTheme,
  onDeleteTheme,
}: {
  themes: PublicMenuEditorTheme[]
  fontTheme: string | null
  colorTheme: string | null
  onChange: MenuEditorProps['onThemeChange']
  onSaveTheme?: MenuEditorProps['onSaveTheme']
  onDeleteTheme?: MenuEditorProps['onDeleteTheme']
}) {
  const [form, setForm] = useState<ThemeForm | null>(null)
  const [busy, setBusy] = useState(false)

  const selectedOf = (type: ThemeType) =>
    themes.find(
      (theme) =>
        theme.type === type &&
        theme.name === (type === 'FONT' ? fontTheme : colorTheme),
    )

  const openForm = (type: ThemeType, theme?: PublicMenuEditorTheme) => {
    const base = theme ?? selectedOf(type)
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

  const selectedColors = asStringRecord(selectedOf('COLOR')?.value)

  return (
    <section aria-label="Themes" className="space-y-4">
      <PanelHeading title="Themes" />
      <ThemeTypeSection
        type="FONT"
        title="Typography"
        icon={<Type aria-hidden className="size-3.5" />}
        themes={themes}
        selected={fontTheme}
        onSelect={(value) => onChange('FONT', value)}
        onCustomize={onSaveTheme ? () => openForm('FONT') : undefined}
        customizeLabel="New font theme"
        onEdit={(theme) => openForm('FONT', theme)}
        onDelete={onDeleteTheme ? (theme) => void deleteTheme(theme) : undefined}
        busy={busy}
      />
      <ThemeTypeSection
        type="COLOR"
        title="Colors"
        icon={<Palette aria-hidden className="size-3.5" />}
        themes={themes}
        selected={colorTheme}
        onSelect={(value) => onChange('COLOR', value)}
        onCustomize={onSaveTheme ? () => openForm('COLOR') : undefined}
        customizeLabel="Customize colors"
        onEdit={(theme) => openForm('COLOR', theme)}
        onDelete={onDeleteTheme ? (theme) => void deleteTheme(theme) : undefined}
        busy={busy}
      >
        {Object.keys(selectedColors).length > 0 && (
          <div className="flex gap-1" aria-hidden>
            {COLOR_FIELDS.map(({ key }) => {
              const color = toHexColor(selectedColors[key])
              return color ? (
                <span
                  key={key}
                  className="size-5 rounded-full border border-border"
                  style={{ backgroundColor: color }}
                />
              ) : null
            })}
          </div>
        )}
      </ThemeTypeSection>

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
          {form.type === 'FONT'
            ? FONT_FIELDS.map(({ key, label }) => (
                <label key={key} className="block space-y-1 text-sm">
                  <span className="text-xs font-medium text-muted-foreground">{label}</span>
                  <Input
                    size="sm"
                    value={form.value[key] ?? ''}
                    onChange={(event) => setFormValue(setForm, key, event.target.value)}
                  />
                </label>
              ))
            : COLOR_FIELDS.map(({ key, label }) => (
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
  children,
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
  children?: ReactNode
}) {
  const ofType = themes.filter((theme) => theme.type === type)
  const editable = ofType.filter((theme) => theme.editable)

  return (
    <div className="space-y-2">
      <label className="block space-y-1 text-sm">
        <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          {icon}
          {title}
        </span>
        <Select
          size="sm"
          value={selected ?? ''}
          onChange={(event) => onSelect(event.target.value || null)}
        >
          <option value="">Default</option>
          {ofType.map((theme) => (
            <option key={theme.name} value={theme.name}>
              {theme.name}
            </option>
          ))}
        </Select>
      </label>
      {children}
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
              <span className="truncate">{theme.name}</span>
              <span className="flex shrink-0 gap-1">
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  onClick={() => onEdit(theme)}
                >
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
