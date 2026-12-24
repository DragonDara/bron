import { Editor, Frame, ROOT_NODE, useEditor, type Node as CraftNode } from '@craftjs/core'
import {
  type MouseEvent,
  type ReactNode,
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
  ImageUploadContext,
  StyleClipboardContext,
} from './editor-context'
import { CatalogPanel, ElementsPanel } from './EditorSidebar'
import { LayersPanel } from './EditorLayers'
import { useThemeOverridesReset } from './editor-hooks'
import { type EditorDevice, FloatingBar } from './FloatingBar'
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
  save: () => void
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
  onSave: (serialData: string) => Promise<boolean | void>
  onDirtyChange: (isDirty: boolean) => void
  saving?: boolean
  /** Renders the page top bar; receives the editor's save control. */
  renderTopBar?: (controls: MenuEditorTopBarControls) => ReactNode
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

export function MenuEditor({
  initialNodes,
  payload,
  onUploadImage,
  ...props
}: MenuEditorProps) {
  const data = Object.keys(initialNodes).length
    ? JSON.stringify(withoutMissingChildren(initialNodes))
    : JSON.stringify(DEFAULT_LAYOUT)

  return (
    <EditorPayloadContext.Provider value={payload}>
      <ImageUploadContext.Provider value={onUploadImage ?? null}>
        <Editor resolver={MENU_BLOCK_RESOLVER}>
          <EditorWorkspace payload={payload} data={data} {...props} />
        </Editor>
      </ImageUploadContext.Provider>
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
  renderTopBar,
}: Omit<MenuEditorProps, 'initialNodes' | 'onUploadImage'> & {
  data: string
}) {
  const { query } = useEditor()
  useThemeOverridesReset(fontTheme, colorTheme)
  const { serialized } = useEditor((_state, editorQuery) => ({
    serialized: editorQuery.serialize(),
  }))
  const [device, setDevice] = useState<EditorDevice>('mobile')
  const savedSnapshot = useRef<string | null>(null)
  const [savingLocally, setSavingLocally] = useState(false)
  const isSaving = saving || savingLocally

  useEffect(() => {
    if (savedSnapshot.current === null) {
      // <Frame> deserializes the draft during render, after this component
      // collected its first (empty) snapshot, so read the live tree instead.
      if (!query.getNodes()[ROOT_NODE]) return
      savedSnapshot.current = query.serialize()
      onDirtyChange(false)
      return
    }
    onDirtyChange(serialized !== savedSnapshot.current)
  }, [onDirtyChange, query, serialized])

  const save = async () => {
    if (isSaving) return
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

  const fontValue = themeValue(themes, 'FONT', fontTheme)
  const colorValue = themeValue(themes, 'COLOR', colorTheme)
  const themeStyles = publicMenuThemeStyles({
    font: fontValue,
    color: colorValue,
  })
  const controls: MenuEditorTopBarControls = {
    save: () => void save(),
    saving: isSaving,
  }
  const [copiedStyle, setCopiedStyle] = useState<Record<string, unknown> | null>(null)
  const clipboard = useMemo(
    () => ({ copied: copiedStyle, copy: setCopiedStyle }),
    [copiedStyle],
  )

  return (
    <StyleClipboardContext.Provider value={clipboard}>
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
      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[17rem_minmax(0,1fr)_19rem] lg:overflow-hidden">
        <aside
          aria-label="Menu content"
          className="relative space-y-5 border-border bg-card p-3 lg:min-h-0 lg:overflow-y-auto lg:border-r"
        >
          <CatalogPanel payload={payload} />
          <ElementsPanel />
          <LayersPanel />
        </aside>
        <section
          aria-label="Canvas"
          className="relative flex min-h-[70vh] flex-col bg-muted lg:min-h-0"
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
            <FloatingBar device={device} onDeviceChange={setDevice} />
          </div>
        </section>
        <aside
          aria-label="Design"
          className="relative space-y-6 border-border bg-card p-3 lg:min-h-0 lg:overflow-y-auto lg:border-l"
        >
          <ThemePanel
            payload={payload}
            themes={themes}
            fontTheme={fontTheme}
            colorTheme={colorTheme}
            onChange={onThemeChange}
            onSaveTheme={onSaveTheme}
            onDeleteTheme={onDeleteTheme}
          />
          <BlockSettingsPanel payload={payload} />
        </aside>
      </div>
    </div>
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
