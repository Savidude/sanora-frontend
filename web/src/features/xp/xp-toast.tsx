import { useEffect } from 'react'

/** How long the toast stays, matching `--animate-toast` in index.css. */
const TOAST_MS = 2400

/** What the last reply earned, shown briefly over the reply box. `id` tells one award from the next. */
export type XpToastContent = { id: number; earned: number }

export function XpToast({ toast, onDone }: { toast?: XpToastContent; onDone: () => void }) {
  const id = toast?.id
  useEffect(() => {
    if (id == null) return
    const timer = setTimeout(onDone, TOAST_MS)
    return () => clearTimeout(timer)
    // oxlint-disable-next-line react/exhaustive-deps -- only a new award restarts the clock
  }, [id])

  // The live region stays on the page, so a screen reader announces what appears in it.
  return (
    <div role="status" className="pointer-events-none absolute inset-x-0 bottom-full mb-space-sm flex justify-center">
      {toast && (
        <span
          key={toast.id}
          className="rounded-full border border-container-blue-soft bg-surface-pure px-space-md py-1.5 text-body-md font-extrabold text-primary shadow-layer-3 motion-safe:animate-toast"
        >
          +{toast.earned} XP
        </span>
      )}
    </div>
  )
}
