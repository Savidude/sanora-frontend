import * as DialogPrimitive from '@radix-ui/react-dialog'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

const Sheet = DialogPrimitive.Root
const SheetClose = DialogPrimitive.Close
const SheetTitle = DialogPrimitive.Title
const SheetDescription = DialogPrimitive.Description

/**
 * A card that rises from the bottom of the screen. The page below the app
 * header is dimmed and blurred; the header itself stays crisp.
 */
function SheetContent({ className, children, ...props }: ComponentProps<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-x-0 top-[calc(4rem+env(safe-area-inset-top))] bottom-0 z-30 bg-surface-pure/65 backdrop-blur-[1.5px] motion-safe:data-[state=open]:animate-fade-in" />
      <DialogPrimitive.Content
        className={cn(
          // DESIGN.md "Layer 3 (Overlays & Dialog Modals)"
          'fixed inset-x-0 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-30 mx-auto flex max-h-[calc(100dvh-6rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] w-[calc(100%-2rem)] max-w-xl flex-col overflow-y-auto overscroll-contain rounded-md bg-surface-pure shadow-layer-3 outline-none motion-safe:data-[state=open]:animate-sheet-in',
          className,
        )}
        {...props}
      >
        <div aria-hidden className="flex shrink-0 justify-center pt-space-sm pb-1">
          <div className="h-1 w-10 rounded-full bg-surface-muted" />
        </div>
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}

export { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle }
