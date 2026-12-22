import { ROOT_NODE, useEditor } from '@craftjs/core'
import { type ReactElement, useCallback } from 'react'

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
