import { createContext, useContext } from 'react'
import type { PublicMenuPayload } from '../payload'

export const EditorPayloadContext = createContext<PublicMenuPayload | null>(
  null,
)

export const ImageUploadContext = createContext<
  ((file: File) => Promise<string>) | null
>(null)

export function useEditorPayload(): PublicMenuPayload {
  const payload = useContext(EditorPayloadContext)
  if (!payload) throw new Error('Menu editor payload is not available.')
  return payload
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export const BLOCK_LABELS: Record<string, string> = {
  ContainerBlock: 'Page',
  HeaderBlock: 'Header',
  NavigatorBlock: 'Navigation',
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
): string {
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
