import { ROOT_NODE, useEditor } from '@craftjs/core'
import { type ReactElement, useCallback, useEffect, useRef } from 'react'

/**
 * Inserts a block after the selected block (or at the end of the page) and
 * selects it, mirroring where a guest expects the new section to appear.
 */
export function useInsertBlock(): (element: ReactElement) => void {
  const { actions, query } = useEditor()

  return useCallback(
    (element: ReactElement) => {
      const tree = query.parseReactElement(element).toNodeTree()
      let parentId: string = ROOT_NODE
      let index: number | undefined
      const selectedId = query.getEvent('selected').first()
      const selectedNode =
        selectedId && selectedId !== ROOT_NODE
          ? query.getState().nodes[selectedId]
          : undefined
      const parent = selectedNode?.data.parent
      if (selectedId && parent && query.getState().nodes[parent]) {
        parentId = parent
        index =
          query.getState().nodes[parent].data.nodes.indexOf(selectedId) + 1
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

const THEME_PROPS = {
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

/**
 * Picking a theme restyles the whole menu, as in Biztro: block colors or fonts
 * that would override it are cleared so blocks follow the theme again.
 */
export function useThemeOverridesReset(
  fontTheme: string | null,
  colorTheme: string | null,
): void {
  const { actions, query } = useEditor()
  const previous = useRef({ fontTheme, colorTheme })

  useEffect(() => {
    const props = [
      ...(previous.current.fontTheme !== fontTheme ? THEME_PROPS.FONT : []),
      ...(previous.current.colorTheme !== colorTheme ? THEME_PROPS.COLOR : []),
    ]
    previous.current = { fontTheme, colorTheme }
    if (props.length === 0) return

    for (const [id, node] of Object.entries(query.getState().nodes)) {
      const current = node.data.props as Record<string, unknown>
      if (!props.some((prop) => prop in current)) continue
      actions.history.ignore().setProp(id, (next: Record<string, unknown>) => {
        for (const prop of props) delete next[prop]
      })
    }
  }, [actions, colorTheme, fontTheme, query])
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
