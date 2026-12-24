import { useEditor } from '@craftjs/core'
import { type ReactNode, useCallback, useState } from 'react'
import { ConfirmDialog } from '@ury/ui'
import { DeleteBlockContext } from './editor-context'

/** Phone taps are easy to miss, so removing a block asks first there. */
export function DeleteBlockProvider({ children }: { children: ReactNode }) {
  const { actions } = useEditor()
  const [pending, setPending] = useState<string | null>(null)

  const requestDelete = useCallback(
    (id: string) => {
      if (window.matchMedia?.('(max-width: 1023px)').matches) setPending(id)
      else actions.delete(id)
    },
    [actions],
  )

  return (
    <DeleteBlockContext.Provider value={requestDelete}>
      {children}
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => !open && setPending(null)}
        title="Delete block?"
        description="You can bring it back with Undo."
        confirmLabel="Delete"
        confirmVariant="danger"
        onConfirm={() => {
          if (pending) actions.delete(pending)
          setPending(null)
        }}
      />
    </DeleteBlockContext.Provider>
  )
}
