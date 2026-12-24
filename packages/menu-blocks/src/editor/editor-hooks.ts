import { ROOT_NODE, useEditor, type NodeTree } from '@craftjs/core'
import { type ReactElement, useCallback, useEffect, useRef } from 'react'

/**
 * Inserts a block after the selected block (or at the end of the page) and
 * selects it, mirroring where a guest expects the new section to appear.
 */
function useInsertTree(): (tree: NodeTree) => void {
  const { actions, query } = useEditor()

  return useCallback(
    (tree: NodeTree) => {
      const newName = tree.nodes[tree.rootNodeId].data.name
      let parentId: string = ROOT_NODE
      let index: number | undefined
      const selectedId = query.getEvent('selected').first()
      const nodes = query.getState().nodes
      const selectedNode =
        selectedId && selectedId !== ROOT_NODE ? nodes[selectedId] : undefined
      const parent = selectedNode?.data.parent
      if (selectedId && selectedNode?.data.name === 'MenuSectionBlock' && newName === 'CategoryBlock') {
        parentId = selectedId
      } else if (selectedId && parent && nodes[parent]) {
        // Sections are not nested, so a new one goes after the top-level block.
        let anchor = selectedId
        let target = parent
        while (newName === 'MenuSectionBlock' && target !== ROOT_NODE) {
          anchor = target
          target = nodes[target]?.data.parent ?? ROOT_NODE
        }
        parentId = target
        index = nodes[target].data.nodes.indexOf(anchor) + 1
      }
      actions.addNodeTree(tree, parentId, index)
      actions.selectNode(tree.rootNodeId)
      const newId = tree.rootNodeId
      window.requestAnimationFrame(() => {
        const dom = query.getState().nodes[newId]?.dom
        if (dom && typeof dom.scrollIntoView === 'function') {
          dom.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
        }
      })
    },
    [actions, query],
  )
}

export function useInsertBlock(): (element: ReactElement) => void {
  const { query } = useEditor()
  const insert = useInsertTree()

  return useCallback(
    (element: ReactElement) =>
      insert(query.parseReactElement(element).toNodeTree()),
    [insert, query],
  )
}

/** Copies a block with everything inside it, such as a section's categories. */
export function useDuplicateBlock(): (id: string) => void {
  const { query } = useEditor()
  const insert = useInsertTree()

  return useCallback(
    (sourceId: string) => {
      const nodes: NodeTree['nodes'] = {}
      const clone = (id: string, parent: string | null): string => {
        const data = structuredClone(query.node(id).toSerializedNode())
        const newId = Math.random().toString(36).slice(2, 12)
        const children = data.nodes.map((child) => clone(child, newId))
        nodes[newId] = query
          .parseSerializedNode({
            ...data,
            parent: parent ?? data.parent,
            nodes: children,
          })
          .toNode((node) => {
            node.id = newId
          })
        return newId
      }
      const rootNodeId = clone(sourceId, null)
      insert({ rootNodeId, nodes })
    },
    [insert, query],
  )
}

export const THEME_PROPS = {
  COLOR: [
    'color',
    'backgroundColor',
    'accentColor',
    'categoryColor',
    'itemColor',
    'priceColor',
    'descriptionColor',
  ],
  FONT: [
    'fontFamily',
    'categoryFontFamily',
    'itemFontFamily',
    'priceFontFamily',
    'descriptionFontFamily',
  ],
}

/** Removes block overrides so blocks follow the selected theme again. */
export function useClearThemeOverrides(): (type: 'FONT' | 'COLOR') => void {
  const { actions, query } = useEditor()

  return useCallback(
    (type) => {
      const props = THEME_PROPS[type]
      for (const [id, node] of Object.entries(query.getState().nodes)) {
        const current = node.data.props as Record<string, unknown>
        if (!props.some((prop) => prop in current)) continue
        actions.history.ignore().setProp(id, (next: Record<string, unknown>) => {
          for (const prop of props) delete next[prop]
        })
      }
    },
    [actions, query],
  )
}

/**
 * Picking a theme restyles the whole menu, as in Biztro. This covers themes
 * selected outside the picker, such as a newly saved custom theme.
 */
export function useThemeOverridesReset(
  fontTheme: string | null,
  colorTheme: string | null,
): void {
  const clear = useClearThemeOverrides()
  const previous = useRef({ fontTheme, colorTheme })

  useEffect(() => {
    const changed = previous.current
    previous.current = { fontTheme, colorTheme }
    if (changed.fontTheme !== fontTheme) clear('FONT')
    if (changed.colorTheme !== colorTheme) clear('COLOR')
  }, [clear, colorTheme, fontTheme])
}

/** Collects which catalog courses/items are already referenced by blocks. */
export function usePlacedCatalog(): {
  courses: Set<string>
  items: Set<string>
} {
  return useEditor((state) => {
    const courses = new Set<string>()
    const items = new Set<string>()
    for (const node of Object.values(state.nodes)) {
      const props = node.data.props as Record<string, unknown>
      if (node.data.name === 'CategoryBlock' && typeof props.course === 'string') {
        courses.add(props.course)
      }
      if (node.data.name === 'ItemBlock' && typeof props.item_code === 'string') {
        items.add(props.item_code)
      }
    }
    return { courses, items }
  })
}
