import * as DialogPrimitive from '@radix-ui/react-dialog'
import { useRef, useState, type ComponentProps, type PointerEvent } from 'react'
import { cn } from '@/lib/utils'

const Sheet = DialogPrimitive.Root
const SheetClose = DialogPrimitive.Close
const SheetTitle = DialogPrimitive.Title
const SheetDescription = DialogPrimitive.Description

/**
 * A card that rises from the bottom of the screen. The page below the app
 * header is dimmed and blurred; the header itself stays crisp.
 */
function SheetContent({ className, children, style, ...props }: ComponentProps<typeof DialogPrimitive.Content>) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const dragStart = useRef<number | null>(null)
  const [offset, setOffset] = useState(0)
  const [dragging, setDragging] = useState(false)

  function onPointerDown(event: PointerEvent<HTMLElement>) {
    // Only the handle and anything marked data-sheet-drag (the banner image) start a drag.
    const target = event.target as HTMLElement
    if (!target.closest('[data-sheet-drag]') || target.closest('button')) return
    dragStart.current = event.clientY
    setDragging(true)
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  function onPointerMove(event: PointerEvent<HTMLElement>) {
    if (dragStart.current != null) setOffset(Math.max(0, event.clientY - dragStart.current))
  }
  function onPointerUp(event: PointerEvent<HTMLElement>) {
    if (dragStart.current == null) return
    const dragged = Math.max(0, event.clientY - dragStart.current)
    dragStart.current = null
    setDragging(false)
    setOffset(0)
    if (dragged > 100) closeRef.current?.click()
  }

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-x-0 top-[calc(4rem+env(safe-area-inset-top))] bottom-0 z-30 bg-surface-pure/65 backdrop-blur-[1.5px] motion-safe:data-[state=open]:animate-fade-in" />
      <DialogPrimitive.Content
        className={cn(
          // DESIGN.md "Layer 3 (Overlays & Dialog Modals)"
          'fixed inset-x-0 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-30 mx-auto flex max-h-[calc(100dvh-6rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] w-[calc(100%-2rem)] max-w-xl flex-col overflow-y-auto overscroll-contain rounded-md bg-surface-pure shadow-layer-3 outline-none motion-safe:data-[state=open]:animate-sheet-in',
          className,
        )}
        style={{
          ...style,
          transform: offset ? `translateY(${offset}px)` : undefined,
          transition: dragging ? 'none' : 'transform 200ms ease-out',
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        {...props}
      >
        <DialogPrimitive.Close ref={closeRef} tabIndex={-1} aria-hidden className="hidden" />
        <div
          aria-hidden
          className="flex shrink-0 cursor-grab touch-none justify-center border-b border-border-subtle bg-surface-subtle pt-3 pb-3 active:cursor-grabbing"
          data-sheet-drag
        >
          <div className="h-1.5 w-14 rounded-full bg-border-strong" />
        </div>
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}

export { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle }
