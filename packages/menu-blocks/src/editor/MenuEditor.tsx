import {
  Editor,
  Frame,
  ROOT_NODE,
  useEditor,
  useNode,
} from '@craftjs/core'
import { Layers } from '@craftjs/layers'
import { publicMenuThemeStyles } from '../MenuRenderer'
import {
  createContext,
  type CSSProperties,
  type FC,
  type ReactElement,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react'
import { Button, Checkbox, Input, Select } from '@ury/ui'
import type { PublicMenuPayload } from '../payload'

export interface PublicMenuEditorTheme {
  id: string
  name: string
  type: 'FONT' | 'COLOR'
  editable: boolean
  value: unknown
}

export interface PublicMenuEditorThemeInput {
  id?: string
  name: string
  type: 'FONT' | 'COLOR'
  value: Record<string, string>
}

export interface MenuEditorProps {
  payload: PublicMenuPayload
  initialNodes: Record<string, unknown>
  themes: PublicMenuEditorTheme[]
  fontTheme: string | null
  colorTheme: string | null
  onThemeChange: (type: 'FONT' | 'COLOR', name: string | null) => void
  onSaveTheme?: (theme: PublicMenuEditorThemeInput) => Promise<boolean>
  onDeleteTheme?: (id: string) => Promise<boolean>
  onSave: (serialData: string) => Promise<boolean | void>
  onDirtyChange: (isDirty: boolean) => void
  saving?: boolean
}

type EditorPayload = PublicMenuPayload
type CraftMetadata = {
  displayName: string
  props: Record<string, unknown>
}
type CraftBlock<P = Record<string, never>> = FC<P> & {
  craft: CraftMetadata
}

const EditorPayloadContext = createContext<EditorPayload | null>(null)

const DEFAULT_LAYOUT = {
  ROOT: {
    type: { resolvedName: 'ContainerBlock' },
    isCanvas: true,
    props: {},
    displayName: 'ContainerBlock',
    custom: {},
    hidden: false,
    nodes: ['header', 'navigator'],
    linkedNodes: {},
  },
  header: {
    type: { resolvedName: 'HeaderBlock' },
    isCanvas: false,
    props: {},
    displayName: 'HeaderBlock',
    custom: {},
    hidden: false,
    nodes: [],
    linkedNodes: {},
    parent: 'ROOT',
  },
  navigator: {
    type: { resolvedName: 'NavigatorBlock' },
    isCanvas: false,
    props: {},
    displayName: 'NavigatorBlock',
    custom: {},
    hidden: false,
    nodes: [],
    linkedNodes: {},
    parent: 'ROOT',
  },
}

export function MenuEditor({
  payload,
  initialNodes,
  themes,
  fontTheme,
  colorTheme,
  onThemeChange,
  onSaveTheme,
  onDeleteTheme,
  onSave,
  onDirtyChange,
  saving = false,
}: MenuEditorProps) {
  const data = Object.keys(initialNodes).length
    ? JSON.stringify(initialNodes)
    : JSON.stringify(DEFAULT_LAYOUT)

  return (
    <EditorPayloadContext.Provider value={payload}>
      <Editor
        resolver={{
          ContainerBlock,
          HeaderBlock,
          CategoryBlock,
          FeaturedBlock,
          ItemBlock,
          NavigatorBlock,
          HeadingElement,
          TextElement,
          Heading: HeadingElement,
          Text: TextElement,
        }}
      >
        <EditorWorkspace
          payload={payload}
          data={data}
          themes={themes}
          fontTheme={fontTheme}
          colorTheme={colorTheme}
          onThemeChange={onThemeChange}
          onSaveTheme={onSaveTheme}
          onDeleteTheme={onDeleteTheme}
          onSave={onSave}
          onDirtyChange={onDirtyChange}
          saving={saving}
        />
      </Editor>
    </EditorPayloadContext.Provider>
  )
}

function EditorWorkspace({
  payload,
  data,
  themes,
  fontTheme,
  colorTheme,
  onThemeChange,
  onSaveTheme,
  onDeleteTheme,
  onSave,
  onDirtyChange,
  saving,
}: Omit<MenuEditorProps, 'initialNodes'> & { data?: string }) {
  const { query } = useEditor()
  const { serialized } = useEditor((_state, query) => ({
    serialized: query.serialize(),
  }))
  const selectedFontTheme = themes.find(
    (theme) => theme.type === 'FONT' && theme.name === fontTheme,
  )
  const selectedColorTheme = themes.find(
    (theme) => theme.type === 'COLOR' && theme.name === colorTheme,
  )
  const canvasThemeStyles = publicMenuThemeStyles({
    font: selectedFontTheme
      ? { name: selectedFontTheme.name, value: selectedFontTheme.value }
      : null,
    color: selectedColorTheme
      ? { name: selectedColorTheme.name, value: selectedColorTheme.value }
      : null,
  })
  const savedSnapshot = useRef<string | null>(null)
  const [savingLocally, setSavingLocally] = useState(false)

  useEffect(() => {
    if (savedSnapshot.current === null) {
      savedSnapshot.current = serialized
      onDirtyChange(false)
      return
    }
    onDirtyChange(serialized !== savedSnapshot.current)
  }, [onDirtyChange, serialized])

  const save = async () => {
    setSavingLocally(true)
    try {
      const serialData = query.serialize()
      const result = await onSave(serialData)
      if (result !== false) {
        savedSnapshot.current = serialData
        onDirtyChange(false)
      }
    } finally {
      setSavingLocally(false)
    }
  }

  return (
    <div className="grid min-h-[70vh] gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <aside className="space-y-4 rounded-lg border border-border bg-card p-4">
        <ThemeSelector
          themes={themes}
          fontTheme={fontTheme}
          colorTheme={colorTheme}
          onChange={onThemeChange}
          onSaveTheme={onSaveTheme}
          onDeleteTheme={onDeleteTheme}
        />
        <Toolbox payload={payload} />
        <NodeSettings payload={payload} />
        <section aria-label="Layers" className="space-y-2">
          <h2 className="text-sm font-semibold">Layers</h2>
          <Layers />
        </section>
      </aside>
      <section className="min-w-0 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">Menu layout</h2>
          <Button
            type="button"
            variant="accent"
            disabled={saving || savingLocally}
            onClick={() => void save()}
          >
            {saving || savingLocally ? 'Saving…' : 'Save draft'}
          </Button>
        </div>
        <div className="min-h-[65vh] overflow-auto rounded-lg border border-border bg-muted p-3">
          <div
            className="mx-auto min-h-[60vh] max-w-[28rem] overflow-hidden rounded-md bg-background shadow-sm"
            style={canvasThemeStyles}
          >
            <Frame data={data} />
          </div>
        </div>
      </section>
    </div>
  )
}

function ThemeSelector({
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
  const fontThemes = themes.filter((theme) => theme.type === 'FONT')
  const colorThemes = themes.filter((theme) => theme.type === 'COLOR')
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [themeName, setThemeName] = useState('')
  const [themeType, setThemeType] = useState<'FONT' | 'COLOR'>('FONT')
  const [themeValue, setThemeValue] = useState<Record<string, string>>({})
  const [savingTheme, setSavingTheme] = useState(false)
  const editingTheme = themes.find((theme) => theme.id === editingId)

  useEffect(() => {
    if (!editingTheme) return
    setThemeName(editingTheme.name)
    setThemeType(editingTheme.type)
    setThemeValue(asStringRecord(editingTheme.value))
  }, [editingTheme])

  const startNewTheme = () => {
    setEditingId(null)
    setThemeName('')
    setThemeType('FONT')
    setThemeValue({ fontDisplay: 'Inter', fontText: 'Inter' })
    setFormOpen(true)
  }

  const startEditingTheme = (theme: PublicMenuEditorTheme | undefined) => {
    if (!theme?.editable) return
    setEditingId(theme.id)
    setFormOpen(true)
  }

  const saveTheme = async () => {
    if (!onSaveTheme || !themeName.trim()) return
    setSavingTheme(true)
    try {
      const saved = await onSaveTheme({
        id: editingId ?? undefined,
        name: themeName,
        type: themeType,
        value: themeValue,
      })
      if (saved) setFormOpen(false)
    } finally {
      setSavingTheme(false)
    }
  }

  const deleteTheme = async (theme: PublicMenuEditorTheme | undefined) => {
    if (!theme?.editable || !onDeleteTheme) return
    if (!window.confirm(`Delete theme "${theme.name}"?`)) return
    setSavingTheme(true)
    try {
      if (await onDeleteTheme(theme.id)) {
        setFormOpen(false)
        setEditingId(null)
      }
    } finally {
      setSavingTheme(false)
    }
  }

  return (
    <section aria-label="Themes" className="space-y-3">
      <h2 className="text-sm font-semibold">Themes</h2>
      <label className="block space-y-1 text-sm">
        <span>Font theme</span>
        <Select
          size="sm"
          value={fontTheme ?? ''}
          onChange={(event) => onChange('FONT', event.target.value || null)}
        >
          <option value="">Default</option>
          {fontThemes.map((theme) => (
            <option key={theme.name} value={theme.name}>
              {theme.name}
            </option>
          ))}
        </Select>
      </label>
      <label className="block space-y-1 text-sm">
        <span>Color theme</span>
        <Select
          size="sm"
          value={colorTheme ?? ''}
          onChange={(event) => onChange('COLOR', event.target.value || null)}
        >
          <option value="">Default</option>
          {colorThemes.map((theme) => (
            <option key={theme.name} value={theme.name}>
              {theme.name}
            </option>
          ))}
        </Select>
      </label>
      {onSaveTheme && (
        <div className="space-y-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={startNewTheme}
          >
            New theme
          </Button>
          {themes
            .filter((theme) => theme.editable)
            .map((theme) => {
              const isSelected =
                theme.type === 'FONT'
                  ? fontTheme === theme.name
                  : colorTheme === theme.name
              return (
                <div
                  key={theme.id}
                  className="flex items-center justify-between gap-2 text-sm"
                >
                  <span>{theme.name}</span>
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => startEditingTheme(theme)}
                    >
                      Edit
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={savingTheme || isSelected}
                      onClick={() => void deleteTheme(theme)}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              )
            })}
        </div>
      )}
      {formOpen && onSaveTheme && (
        <div className="space-y-2 rounded-md border border-border p-3">
          <label className="block space-y-1 text-sm">
            <span>Theme name</span>
            <Input
              size="sm"
              value={themeName}
              disabled={Boolean(editingId)}
              onChange={(event) => setThemeName(event.target.value)}
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span>Type</span>
            <Select
              size="sm"
              value={themeType}
              disabled={Boolean(editingId)}
              onChange={(event) => {
                const nextType = event.target.value
                if (nextType !== 'FONT' && nextType !== 'COLOR') return
                setThemeType(nextType)
                setThemeValue(
                  nextType === 'FONT'
                    ? { fontDisplay: 'Inter', fontText: 'Inter' }
                    : {
                        surfaceColor: '#ffffff',
                        brandColor: '#111111',
                        accentColor: '#3b82f6',
                        textColor: '#111111',
                        mutedColor: '#666666',
                      },
                )
              }}
            >
              <option value="FONT">Font</option>
              <option value="COLOR">Color</option>
            </Select>
          </label>
          {(themeType === 'FONT'
            ? ['fontDisplay', 'fontText']
            : ['surfaceColor', 'brandColor', 'accentColor', 'textColor', 'mutedColor']
          ).map((field) => (
            <label key={field} className="block space-y-1 text-sm">
              <span>{field}</span>
              <Input
                size="sm"
                value={themeValue[field] ?? ''}
                onChange={(event) =>
                  setThemeValue((current) => ({
                    ...current,
                    [field]: event.target.value,
                  }))
                }
              />
            </label>
          ))}
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              disabled={savingTheme || !themeName.trim()}
              onClick={() => void saveTheme()}
            >
              {savingTheme ? 'Saving…' : 'Save theme'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={savingTheme}
              onClick={() => setFormOpen(false)}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
    </section>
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

function Toolbox({ payload }: { payload: PublicMenuPayload }) {
  const { actions, query } = useEditor()
  const add = (element: ReactElement) => {
    actions.addNodeTree(query.parseReactElement(element).toNodeTree(), ROOT_NODE)
  }
  const firstCourse = payload.catalog.courses[0]?.name
  const firstItem = payload.catalog.items[0]?.item_code

  return (
    <section aria-label="Blocks" className="space-y-2">
      <h2 className="text-sm font-semibold">Add to menu</h2>
      <div className="grid grid-cols-2 gap-2">
        <ToolboxButton
          element={<HeaderBlock />}
          onClick={() => add(<HeaderBlock />)}
        >
          Header
        </ToolboxButton>
        <ToolboxButton
          element={<NavigatorBlock />}
          onClick={() => add(<NavigatorBlock />)}
        >
          Navigation
        </ToolboxButton>
        <ToolboxButton
          element={<CategoryBlock course={firstCourse ?? ''} />}
          disabled={!firstCourse}
          onClick={() => firstCourse && add(<CategoryBlock course={firstCourse} />)}
        >
          Section
        </ToolboxButton>
        <ToolboxButton
          element={<FeaturedBlock />}
          onClick={() => add(<FeaturedBlock />)}
        >
          Featured
        </ToolboxButton>
        <ToolboxButton
          element={<ItemBlock item_code={firstItem ?? ''} />}
          disabled={!firstItem}
          onClick={() => firstItem && add(<ItemBlock item_code={firstItem} />)}
        >
          Item
        </ToolboxButton>
        <ToolboxButton
          element={<HeadingElement text="Heading" />}
          onClick={() => add(<HeadingElement text="Heading" />)}
        >
          Heading
        </ToolboxButton>
        <ToolboxButton
          element={<TextElement text="Text" />}
          onClick={() => add(<TextElement text="Text" />)}
        >
          Text
        </ToolboxButton>
      </div>
      {!payload.catalog.courses.length && (
        <p className="text-xs text-muted-foreground">
          Add menu sections and items before placing catalog blocks.
        </p>
      )}
    </section>
  )
}

function ToolboxButton({
  children,
  disabled,
  element,
  onClick,
}: {
  children: ReactNode
  disabled?: boolean
  element: ReactElement
  onClick: () => void
}) {
  const { connectors } = useEditor()
  const ref = useCallback(
    (button: HTMLButtonElement | null) => {
      if (button && !disabled) connectors.create(button, element)
    },
    [connectors, disabled, element],
  )

  return (
    <Button
      ref={ref}
      type="button"
      variant="outline"
      size="xs"
      className="w-full"
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </Button>
  )
}

function NodeSettings({ payload }: { payload: PublicMenuPayload }) {
  const { actions, selectedId, name, props } = useEditor((state, query) => {
    const selectedId = query.getEvent('selected').first()
    const node = selectedId ? state.nodes[selectedId] : undefined
    return {
      selectedId,
      name: node?.data.name ?? '',
      props: node?.data.props ?? {},
    }
  })

  const setProp = useCallback(
    (key: string, value: string | boolean) => {
      if (selectedId) {
        actions.setProp(selectedId, (current) => {
          current[key] = value
        })
      }
    },
    [actions, selectedId],
  )

  if (!selectedId) {
    return (
      <section aria-label="Block settings" className="space-y-2">
        <h2 className="text-sm font-semibold">Settings</h2>
        <p className="text-xs text-muted-foreground">Select a block to edit it.</p>
      </section>
    )
  }

  return (
    <section aria-label="Block settings" className="space-y-2">
      <h2 className="text-sm font-semibold">Settings: {name}</h2>
      {(name === 'HeadingElement' || name === 'TextElement') && (
        <TextSetting
          label="Text"
          value={typeof props.text === 'string' ? props.text : ''}
          onChange={(value) => setProp('text', value)}
        />
      )}
      {name === 'CategoryBlock' && (
        <label className="block space-y-1 text-sm">
          <span>Section</span>
          <Select
            size="sm"
            value={typeof props.course === 'string' ? props.course : ''}
            onChange={(event) => setProp('course', event.target.value)}
          >
            {payload.catalog.courses.map((course) => (
              <option key={course.name} value={course.name}>
                {course.course}
              </option>
            ))}
          </Select>
        </label>
      )}
      {name === 'ItemBlock' && (
        <label className="block space-y-1 text-sm">
          <span>Item</span>
          <Select
            size="sm"
            value={typeof props.item_code === 'string' ? props.item_code : ''}
            onChange={(event) => setProp('item_code', event.target.value)}
          >
            {payload.catalog.items.map((item) => (
              <option key={item.item_code} value={item.item_code}>
                {item.name}
              </option>
            ))}
          </Select>
        </label>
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
        </>
      )}
    </section>
  )
}

function TextSetting({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <label className="block space-y-1 text-sm">
      <span>{label}</span>
      <Input
        size="sm"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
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

const ContainerBlock = defineBlock(
  function ContainerBlockView({ children }: { children?: ReactNode }) {
    const {
      connectors: { connect, drag },
      selected,
    } = useNode((node) => ({ selected: node.events.selected }))
    const ref = useCallback(
      (element: HTMLDivElement | null) => {
        if (element) connect(drag(element))
      },
      [connect, drag],
    )

    return (
      <div
        ref={ref}
        className={
          selected ? 'min-h-full outline outline-2 outline-primary' : 'min-h-full'
        }
      >
        {children}
      </div>
    )
  },
  { displayName: 'ContainerBlock', props: {} },
)

const HeaderBlock = defineBlock(function HeaderBlockView() {
  const payload = useEditorPayload()
  const {
    connectors: { connect, drag },
    selected,
  } = useNode((node) => ({ selected: node.events.selected }))
  const ref = useCallback(
    (element: HTMLElement | null) => {
      if (element) connect(drag(element))
    },
    [connect, drag],
  )
  const nodeProps = useCurrentNodeProps()
  const address = Object.values(payload.restaurant.address)
    .filter((value): value is string => typeof value === 'string' && value.length > 0)
    .join(', ')

  return (
    <header
      ref={ref}
      className={`space-y-2 p-4 text-center ${selected ? 'outline outline-2 outline-primary' : ''}`}
      style={{ backgroundColor: asCssColor(nodeProps.backgroundColor) }}
    >
      {nodeProps.showBanner === true && payload.restaurant.banner && (
        <img
          className="mx-auto max-h-32 w-full object-cover"
          src={payload.restaurant.banner}
          alt=""
        />
      )}
      {nodeProps.showLogo === true && payload.restaurant.logo && (
        <img
          className="mx-auto h-16 w-16 rounded-full object-cover"
          src={payload.restaurant.logo}
          alt=""
        />
      )}
      <h1 className="text-2xl font-semibold">{payload.restaurant.name}</h1>
      {payload.restaurant.description && (
        <p className="text-sm text-muted-foreground">{payload.restaurant.description}</p>
      )}
      {nodeProps.showAddress === true && (payload.restaurant.phone || address) && (
        <p className="text-sm text-muted-foreground">
          {[payload.restaurant.phone, address].filter(Boolean).join(' · ')}
        </p>
      )}
    </header>
  )
}, {
  displayName: 'HeaderBlock',
  props: { showLogo: true, showBanner: true, showAddress: true },
})

const CategoryBlock = defineBlock(function CategoryBlockView({
  course,
}: {
  course?: string
}) {
  const payload = useEditorPayload()
  const {
    connectors: { connect, drag },
    selected,
  } = useNode((node) => ({ selected: node.events.selected }))
  const ref = useCallback(
    (element: HTMLElement | null) => {
      if (element) connect(drag(element))
    },
    [connect, drag],
  )
  const selectedCourse = payload.catalog.courses.find(
    (candidate) => candidate.name === course,
  )
  const items = payload.catalog.items.filter((item) => item.course === course)

  return (
    <section
      ref={ref}
      className={`space-y-2 p-4 ${selected ? 'outline outline-2 outline-primary' : ''}`}
    >
      <h2 className="text-lg font-semibold">{selectedCourse?.course ?? 'Menu section'}</h2>
      {items.map((item) => (
        <article className="border-b border-border py-2" key={item.item_code}>
          <div className="flex justify-between gap-2">
            <span>{item.name}</span>
            <span>{formatPrice(item.price, payload.restaurant.currency)}</span>
          </div>
          {item.description && (
            <p className="text-sm text-muted-foreground">{item.description}</p>
          )}
        </article>
      ))}
    </section>
  )
}, { displayName: 'CategoryBlock', props: { course: '' } })

const FeaturedBlock = defineBlock(function FeaturedBlockView() {
  const payload = useEditorPayload()
  const {
    connectors: { connect, drag },
    selected,
  } = useNode((node) => ({ selected: node.events.selected }))
  const ref = useCallback(
    (element: HTMLElement | null) => {
      if (element) connect(drag(element))
    },
    [connect, drag],
  )
  const items = payload.catalog.items.filter((item) => item.featured)

  return (
    <section
      ref={ref}
      className={`space-y-2 p-4 ${selected ? 'outline outline-2 outline-primary' : ''}`}
    >
      <h2 className="text-lg font-semibold">Featured</h2>
      {items.map((item) => (
        <p key={item.item_code}>
          {item.name} · {formatPrice(item.price, payload.restaurant.currency)}
        </p>
      ))}
    </section>
  )
}, { displayName: 'FeaturedBlock', props: {} })

const ItemBlock = defineBlock(function ItemBlockView({
  item_code,
}: {
  item_code?: string
}) {
  const payload = useEditorPayload()
  const {
    connectors: { connect, drag },
    selected,
  } = useNode((node) => ({ selected: node.events.selected }))
  const ref = useCallback(
    (element: HTMLElement | null) => {
      if (element) connect(drag(element))
    },
    [connect, drag],
  )
  const item = payload.catalog.items.find((candidate) => candidate.item_code === item_code)

  return (
    <article
      ref={ref}
      className={`p-4 ${selected ? 'outline outline-2 outline-primary' : ''}`}
    >
      {item ? (
        <>
          <div className="flex justify-between gap-2">
            <span>{item.name}</span>
            <span>{formatPrice(item.price, payload.restaurant.currency)}</span>
          </div>
          {item.description && (
            <p className="text-sm text-muted-foreground">{item.description}</p>
          )}
        </>
      ) : (
        <span className="text-sm text-muted-foreground">Select an item in settings.</span>
      )}
    </article>
  )
}, { displayName: 'ItemBlock', props: { item_code: '' } })

const NavigatorBlock = defineBlock(function NavigatorBlockView() {
  const payload = useEditorPayload()
  const {
    connectors: { connect, drag },
    selected,
  } = useNode((node) => ({ selected: node.events.selected }))
  const ref = useCallback(
    (element: HTMLElement | null) => {
      if (element) connect(drag(element))
    },
    [connect, drag],
  )

  return (
    <nav
      ref={ref}
      className={`flex flex-wrap justify-center gap-2 p-3 ${selected ? 'outline outline-2 outline-primary' : ''}`}
      aria-label="Menu sections"
    >
      {payload.catalog.courses.map((course) => (
        <span className="rounded-full border border-border px-3 py-1 text-sm" key={course.name}>
          {course.course}
        </span>
      ))}
    </nav>
  )
}, { displayName: 'NavigatorBlock', props: {} })

const HeadingElement = defineBlock(function HeadingElementView({
  text = 'Heading',
}: {
  text?: string
}) {
  return <EditableText as="h2" text={text} />
}, {
  displayName: 'HeadingElement',
  props: { text: 'Heading' },
})

const TextElement = defineBlock(function TextElementView({
  text = 'Text',
}: {
  text?: string
}) {
  return <EditableText as="p" text={text} />
}, {
  displayName: 'TextElement',
  props: { text: 'Text' },
})

function EditableText({
  as,
  text,
}: {
  as: 'h2' | 'p'
  text: string
}) {
  const {
    connectors: { connect, drag },
    selected,
  } = useNode((node) => ({ selected: node.events.selected }))
  const connectRef = useCallback(
    (element: HTMLElement | null) => {
      if (element) connect(drag(element))
    },
    [connect, drag],
  )
  const headingRef = useCallback(
    (element: HTMLHeadingElement | null) => connectRef(element),
    [connectRef],
  )
  const paragraphRef = useCallback(
    (element: HTMLParagraphElement | null) => connectRef(element),
    [connectRef],
  )
  const style: CSSProperties = {
    border: selected ? '2px solid currentColor' : undefined,
    padding: '0.5rem',
  }
  return as === 'h2' ? (
    <h2 ref={headingRef} style={style}>{text}</h2>
  ) : (
    <p ref={paragraphRef} style={style}>{text}</p>
  )
}

function useCurrentNodeProps() {
  const { props } = useNode((node) => ({ props: node.data.props }))
  return isRecord(props) ? props : {}
}

function useEditorPayload() {
  const payload = useContext(EditorPayloadContext)
  if (!payload) throw new Error('Menu editor payload is not available.')
  return payload
}

function formatPrice(price: number, currency: string | null): string {
  if (!currency) return String(price)
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(price)
}

function asCssColor(value: unknown): string | undefined {
  if (typeof value === 'string') return value
  if (
    typeof value === 'object' &&
    value !== null &&
    'r' in value &&
    'g' in value &&
    'b' in value &&
    typeof value.r === 'number' &&
    typeof value.g === 'number' &&
    typeof value.b === 'number'
  ) {
    const alpha = 'a' in value && typeof value.a === 'number' ? value.a : 1
    return `rgba(${value.r}, ${value.g}, ${value.b}, ${alpha})`
  }
  return undefined
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function defineBlock<P>(
  component: FC<P>,
  craft: CraftMetadata,
): CraftBlock<P> {
  return Object.assign(component, { craft })
}
