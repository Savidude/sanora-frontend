import * as PopoverPrimitive from '@radix-ui/react-popover'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

const Popover = PopoverPrimitive.Root
const PopoverTrigger = PopoverPrimitive.Trigger

// DESIGN.md "Layer 3 (Overlays & Dialog Modals)"
function PopoverContent({ className, children, sideOffset = 4, collisionPadding = 16, ...props }: ComponentProps<typeof PopoverPrimitive.Content>) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        className={cn(
          'z-50 w-79 max-w-(--radix-popover-content-available-width) rounded-lg border border-container-blue-soft bg-surface-pure p-space-md shadow-layer-3 outline-none motion-safe:data-[state=open]:animate-fade-in',
          className,
        )}
        {...props}
      >
        {children}
        <PopoverPrimitive.Arrow width={14} height={7} className="fill-surface-pure" />
      </PopoverPrimitive.Content>
    </PopoverPrimitive.Portal>
  )
}

export { Popover, PopoverContent, PopoverTrigger }
