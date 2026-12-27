import { createContext, useContext } from 'react'
import type { PublicMenuPayload } from '../payload'

export const EditorPayloadContext = createContext<PublicMenuPayload | null>(
  null,
)

export type ImageLibrary = {
  /** Uploads a page background image and resolves to its public URL. */
  upload?: (file: File) => Promise<string>
  /** Previously uploaded background images, newest first. */
  list?: () => Promise<string[]>
}

export const ImageLibraryContext = createContext<ImageLibrary>({})

/** Removes a block, asking first where the editor runs on a phone. */
export const DeleteBlockContext = createContext<(id: string) => void>(
  () => undefined,
)

export function useEditorPayload(): PublicMenuPayload {
  const payload = useContext(EditorPayloadContext)
  if (!payload) throw new Error('Menu editor payload is not available.')
  return payload
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isHeading(name: string): boolean {
  return name === 'HeadingElement' || name === 'Heading'
}

export type StyleClipboard = {
  copied: Record<string, unknown> | null
  copy: (props: Record<string, unknown>) => void
}

export const StyleClipboardContext = createContext<StyleClipboard>({
  copied: null,
  copy: () => undefined,
})

export const BLOCK_LABELS: Record<string, string> = {
  ContainerBlock: 'Page',
  HeaderBlock: 'Header',
  NavigatorBlock: 'Navigation',
  MenuSectionBlock: 'Menu section',
  CategoryBlock: 'Category',
  FeaturedBlock: 'Featured',
  ItemBlock: 'Item',
  HeadingElement: 'Heading',
  Heading: 'Heading',
  TextElement: 'Text',
  Text: 'Text',
}

/** Human label for a block; catalog blocks show the referenced name. */
export function blockLabel(
  name: string,
  props: Record<string, unknown>,
  payload: PublicMenuPayload,
  custom?: unknown,
): string {
  if (isRecord(custom) && typeof custom.label === 'string' && custom.label) {
    return custom.label
  }
  if (name === 'MenuSectionBlock' && typeof props.title === 'string' && props.title) {
    return props.title
  }
  if (name === 'CategoryBlock' && typeof props.course === 'string') {
    const course = payload.catalog.courses.find(
      (candidate) => candidate.name === props.course,
    )
    if (course) return course.course
  }
  if (name === 'ItemBlock' && typeof props.item_code === 'string') {
    const item = payload.catalog.items.find(
      (candidate) => candidate.item_code === props.item_code,
    )
    if (item) return item.name
  }
  return BLOCK_LABELS[name] ?? name
}
