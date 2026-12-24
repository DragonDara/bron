import { Editor, Frame, ROOT_NODE, useEditor, type Node as CraftNode } from '@craftjs/core'
import {
  Layers2,
  Palette,
  Plus,
  SlidersHorizontal,
  type LucideIcon,
} from 'lucide-react'
import {
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Button, cn } from '@ury/ui'
import { collectMenuFonts, useMenuFonts } from '../fonts'
import { MenuRenderProvider, publicMenuThemeStyles } from '../MenuRenderer'
import type { PublicMenuPayload } from '../payload'
import { BlockSettingsPanel } from './BlockSettingsPanel'
import { MENU_BLOCK_RESOLVER } from './blocks'
import {
  EditorPayloadContext,
  ImageLibraryContext,
  StyleClipboardContext,
} from './editor-context'
import { CatalogPanel, ElementsPanel } from './EditorSidebar'
import { LayersPanel } from './EditorLayers'
import { DeleteBlockProvider } from './DeleteBlockProvider'
import { EditorTour } from './EditorTour'
import { useThemeOverridesReset } from './editor-hooks'
import { type EditorDevice, FloatingBar } from './FloatingBar'
import { PanelResizer, usePanelSize } from './PanelResizer'
import { ThemePanel } from './ThemePanel'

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

export interface MenuEditorTopBarControls {
  /** Resolves to false when the draft could not be saved. */
  save: () => Promise<boolean>
  saving: boolean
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
  /** Uploads a page background image and resolves to its public URL. */
  onUploadImage?: (file: File) => Promise<string>
  /** Lists previously uploaded background images; keep it referentially stable. */
  onListImages?: () => Promise<string[]>
  onSave: (
    serialData: string,
    options?: { auto: boolean },
  ) => Promise<boolean | void>
  onDirtyChange: (isDirty: boolean) => void
  saving?: boolean
  /** Saves unsaved changes after this many milliseconds without edits. */
  autoSaveDelay?: number
  /** Renders the page top bar; receives the editor's save control. */
  renderTopBar?: (controls: MenuEditorTopBarControls) => ReactNode
  /** Shows the guided tour once, remembering it under this localStorage key. */
  tourStorageKey?: string
}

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
    props: {
      showLogo: true,
      showBanner: true,
      showAddress: true,
      showSocialMedia: true,
    },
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

type MobilePanel = 'elements' | 'themes' | 'layers' | 'settings'

/** Phones show one panel at a time over the canvas, as Biztro's drawers do. */
const MOBILE_PANELS: Array<{ id: MobilePanel; label: string; icon: LucideIcon }> = [
  { id: 'elements', label: 'Elements', icon: Plus },
  { id: 'themes', label: 'Themes', icon: Palette },
  { id: 'layers', label: 'Layers', icon: Layers2 },
  { id: 'settings', label: 'Settings', icon: SlidersHorizontal },
]

const MOBILE_SHEET =
  'max-lg:fixed max-lg:inset-x-0 max-lg:bottom-14 max-lg:z-40 max-lg:max-h-[65vh] max-lg:overflow-y-auto max-lg:rounded-t-xl max-lg:border-t max-lg:shadow-2xl'

export function MenuEditor({
  initialNodes,
  payload,
  onUploadImage,
  onListImages,
  ...props
}: MenuEditorProps) {
  const data = Object.keys(initialNodes).length
    ? JSON.stringify(withoutMissingChildren(initialNodes))
    : JSON.stringify(DEFAULT_LAYOUT)
  const library = useMemo(
    () => ({ upload: onUploadImage, list: onListImages }),
    [onListImages, onUploadImage],
  )

  return (
    <EditorPayloadContext.Provider value={payload}>
      <ImageLibraryContext.Provider value={library}>
        <Editor resolver={MENU_BLOCK_RESOLVER}>
          <EditorWorkspace payload={payload} data={data} {...props} />
        </Editor>
      </ImageLibraryContext.Provider>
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
  saving = false,
  autoSaveDelay,
  renderTopBar,
  tourStorageKey,
}: Omit<MenuEditorProps, 'initialNodes' | 'onUploadImage' | 'onListImages'> & {
  data: string
}) {
  const { query } = useEditor()
  useThemeOverridesReset(fontTheme, colorTheme)
  const { serialized, enabled } = useEditor((state, editorQuery) => ({
    serialized: editorQuery.serialize(),
    enabled: state.options.enabled,
  }))
  const [device, setDevice] = useState<EditorDevice>('mobile')
  const [mobilePanel, setMobilePanel] = useState<MobilePanel | null>(null)
  const savedSnapshot = useRef<string | null>(null)
  const savedThemes = useRef({ fontTheme, colorTheme })
  const failedSnapshot = useRef<string | null>(null)
  const [savingLocally, setSavingLocally] = useState(false)
  const [dirty, setDirty] = useState(false)
  const isSaving = saving || savingLocally

  const updateDirty = useCallback(
    (value: boolean) => {
      setDirty(value)
      onDirtyChange(value)
    },
    [onDirtyChange],
  )

  useEffect(() => {
    if (savedSnapshot.current === null) {
      // <Frame> deserializes the draft during render, after this component
      // collected its first (empty) snapshot, so read the live tree instead.
      if (!query.getNodes()[ROOT_NODE]) return
      savedSnapshot.current = query.serialize()
      updateDirty(false)
      return
    }
    updateDirty(
      serialized !== savedSnapshot.current ||
        fontTheme !== savedThemes.current.fontTheme ||
        colorTheme !== savedThemes.current.colorTheme,
    )
  }, [colorTheme, fontTheme, query, serialized, updateDirty])

  const currentThemes = useRef({ fontTheme, colorTheme })
  currentThemes.current = { fontTheme, colorTheme }

  const save = async (options?: { auto: boolean }): Promise<boolean> => {
    if (isSaving) return false
    setSavingLocally(true)
    const serialData = query.serialize()
    const sentThemes = currentThemes.current
    try {
      const result = await onSave(serialData, options)
      if (result === false) {
        failedSnapshot.current = serialData
        return false
      }
      failedSnapshot.current = null
      savedSnapshot.current = serialData
      savedThemes.current = sentThemes
      // Edits made while the request was in flight are still unsaved.
      updateDirty(
        query.serialize() !== serialData ||
          currentThemes.current.fontTheme !== sentThemes.fontTheme ||
          currentThemes.current.colorTheme !== sentThemes.colorTheme,
      )
      return true
    } finally {
      setSavingLocally(false)
    }
  }
  const saveRef = useRef(save)
  saveRef.current = save

  useEffect(() => {
    // Autosave after a quiet period; a failed draft waits for another change.
    if (!autoSaveDelay || !dirty || !enabled || isSaving) return
    if (serialized === failedSnapshot.current) return
    const timer = window.setTimeout(
      () => void saveRef.current({ auto: true }),
      autoSaveDelay,
    )
    return () => window.clearTimeout(timer)
  }, [autoSaveDelay, colorTheme, dirty, enabled, fontTheme, isSaving, serialized])

  const fontValue = themeValue(themes, 'FONT', fontTheme)
  const colorValue = themeValue(themes, 'COLOR', colorTheme)
  const themeStyles = publicMenuThemeStyles({
    font: fontValue,
    color: colorValue,
  })
  const controls: MenuEditorTopBarControls = {
    save: () => saveRef.current(),
    saving: isSaving,
  }
  const [copiedStyle, setCopiedStyle] = useState<Record<string, unknown> | null>(null)
  const clipboard = useMemo(
    () => ({ copied: copiedStyle, copy: setCopiedStyle }),
    [copiedStyle],
  )
  const [leftPanel, setLeftPanel] = usePanelSize('ury-menu-editor-left', 272)
  const [rightPanel, setRightPanel] = usePanelSize('ury-menu-editor-right', 304)
  const [tourOpen, setTourOpen] = useState(() =>
    Boolean(tourStorageKey && !window.localStorage.getItem(tourStorageKey)),
  )
  const closeTour = useCallback(() => {
    setTourOpen(false)
    if (tourStorageKey) window.localStorage.setItem(tourStorageKey, 'done')
  }, [tourStorageKey])

  return (
    <StyleClipboardContext.Provider value={clipboard}>
    <DeleteBlockProvider>
    <div className="flex h-full min-h-0 flex-col">
      {renderTopBar ? (
        renderTopBar(controls)
      ) : (
        <div className="flex justify-end border-b border-border bg-card p-2">
          <Button type="button" disabled={isSaving} onClick={controls.save}>
            {isSaving ? 'Saving…' : 'Save draft'}
          </Button>
        </div>
      )}
      <div
        className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[var(--editor-left)_0.375rem_minmax(0,1fr)_0.375rem_var(--editor-right)] lg:overflow-hidden"
        style={
          {
            '--editor-left': `${leftPanel.open ? leftPanel.width : 0}px`,
            '--editor-right': `${rightPanel.open ? rightPanel.width : 0}px`,
          } as CSSProperties
        }
      >
        <aside
          aria-label="Menu content"
          className={cn(
            'relative min-w-0 space-y-5 border-border bg-card p-3 lg:min-h-0 lg:overflow-y-auto',
            !leftPanel.open && 'lg:invisible lg:overflow-hidden lg:p-0',
            mobilePanel === 'elements' || mobilePanel === 'layers'
              ? MOBILE_SHEET
              : 'max-lg:hidden',
          )}
        >
          <div className={cn('space-y-5', mobilePanel === 'layers' && 'max-lg:hidden')}>
            <CatalogPanel payload={payload} />
            <ElementsPanel />
          </div>
          <div className={cn(mobilePanel === 'elements' && 'max-lg:hidden')}>
            <LayersPanel />
          </div>
        </aside>
        <PanelResizer
          side="left"
          label="Menu content"
          hideLabel="Hide menu panel"
          showLabel="Show menu panel"
          size={leftPanel}
          onResize={setLeftPanel}
        />
        <section
          aria-label="Canvas"
          className="relative flex min-h-0 min-w-0 flex-col bg-muted"
        >
          <h2 className="sr-only">Menu layout</h2>
          <div className="relative min-h-0 flex-1 overflow-auto px-4 pb-24 pt-4">
            <p className="mb-2 text-center text-xs font-medium text-muted-foreground">
              {device === 'mobile' ? 'Mobile' : 'Desktop'}
            </p>
            <DeviceFrame
              device={device}
              payload={{
                ...payload,
                layout: {
                  ...payload.layout,
                  themes: { font: fontValue, color: colorValue },
                },
              }}
              data={data}
              themeStyles={themeStyles}
            />
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
            <FloatingBar
              device={device}
              onDeviceChange={setDevice}
              onHelp={() => setTourOpen(true)}
            />
          </div>
        </section>
        <PanelResizer
          side="right"
          label="Design"
          hideLabel="Hide design panel"
          showLabel="Show design panel"
          size={rightPanel}
          onResize={setRightPanel}
        />
        <aside
          aria-label="Design"
          className={cn(
            'relative min-w-0 space-y-6 border-border bg-card p-3 lg:min-h-0 lg:overflow-y-auto',
            !rightPanel.open && 'lg:invisible lg:overflow-hidden lg:p-0',
            mobilePanel === 'themes' || mobilePanel === 'settings'
              ? MOBILE_SHEET
              : 'max-lg:hidden',
          )}
        >
          <div className={cn(mobilePanel === 'settings' && 'max-lg:hidden')}>
            <ThemePanel
              payload={payload}
              themes={themes}
              fontTheme={fontTheme}
              colorTheme={colorTheme}
              onChange={onThemeChange}
              onSaveTheme={onSaveTheme}
              onDeleteTheme={onDeleteTheme}
            />
          </div>
          <div className={cn(mobilePanel === 'themes' && 'max-lg:hidden')}>
            <BlockSettingsPanel payload={payload} />
          </div>
        </aside>
      </div>
      <nav
        aria-label="Editor panels"
        data-tour="panels"
        className="grid grid-cols-4 border-t border-border bg-card lg:hidden"
      >
        {MOBILE_PANELS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={mobilePanel === id}
            className={cn(
              'flex flex-col items-center gap-0.5 py-2 text-xs',
              mobilePanel === id ? 'bg-muted text-primary' : 'text-muted-foreground',
            )}
            onClick={() => setMobilePanel((current) => (current === id ? null : id))}
          >
            <Icon aria-hidden className="size-4" />
            {label}
          </button>
        ))}
      </nav>
      {tourOpen && <EditorTour onClose={closeTour} />}
    </div>
    </DeleteBlockProvider>
    </StyleClipboardContext.Provider>
  )
}

function DeviceFrame({
  device,
  payload,
  data,
  themeStyles,
}: {
  device: EditorDevice
  payload: PublicMenuPayload
  data: string
  themeStyles: ReturnType<typeof publicMenuThemeStyles>
}) {
  const { nodes } = useEditor((state) => ({ nodes: state.nodes }))
  const renderNodes = useMemo(() => toRenderNodes(nodes), [nodes])
  useMenuFonts(
    collectMenuFonts(payload.layout.themes?.font?.value, renderNodes),
  )

  // Links inside blocks (maps, phone, socials) must not navigate the editor.
  const preventNavigation = (event: MouseEvent<HTMLElement>) => {
    if (event.target instanceof Element && event.target.closest('a')) {
      event.preventDefault()
    }
  }

  return (
    <div
      data-testid="menu-device-frame"
      data-device={device}
      data-tour="preview"
      className={cn(
        'mx-auto select-none overflow-clip bg-background text-foreground shadow-lg transition-[width] duration-200',
        device === 'mobile'
          ? 'w-[390px] max-w-full rounded-[2rem] border-[6px] border-foreground'
          : 'w-full max-w-[64rem] rounded-lg border border-border',
      )}
    >
      <MenuRenderProvider payload={payload} nodes={renderNodes}>
        <section
          className={cn('menu-content pb-8', device === 'desktop' && 'mx-auto max-w-[48rem]')}
          style={themeStyles}
          onClickCapture={preventNavigation}
        >
          <Frame data={data} />
        </section>
      </MenuRenderProvider>
    </div>
  )
}

/** Craft cannot open a layout that references a block which is not in it. */
function withoutMissingChildren(
  nodes: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(nodes).map(([id, node]) => {
      if (!node || typeof node !== 'object' || !('nodes' in node)) return [id, node]
      const children = (node as { nodes: unknown }).nodes
      return [
        id,
        Array.isArray(children)
          ? {
              ...node,
              nodes: children.filter(
                (child) => typeof child === 'string' && child in nodes,
              ),
            }
          : node,
      ]
    }),
  )
}

/** Converts live Craft nodes into the serialized shape the renderer reads. */
function toRenderNodes(
  nodes: Record<string, CraftNode>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(nodes).map(([id, node]) => [
      id,
      {
        type: { resolvedName: node.data.name },
        props: node.data.props,
        nodes: node.data.nodes,
        hidden: node.data.hidden,
      },
    ]),
  )
}

function themeValue(
  themes: PublicMenuEditorTheme[],
  type: PublicMenuEditorTheme['type'],
  name: string | null,
): { name: string; value: unknown } | null {
  const theme = themes.find(
    (candidate) => candidate.type === type && candidate.name === name,
  )
  return theme ? { name: theme.name, value: theme.value } : null
}
