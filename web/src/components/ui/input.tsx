import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

// DESIGN.md "Inputs & Response Entry": white field, 1px strong slate border,
// cobalt border plus a soft 3px ring when focused.
function Input({ className, type = 'text', ...props }: ComponentProps<'input'>) {
  return (
    <input
      type={type}
      className={cn(
        'h-11 w-full min-w-0 rounded border border-border-strong bg-surface-pure px-space-md text-body-md text-text-headline transition-[border-color,box-shadow] duration-200 outline-none placeholder:text-outline',
        'focus-visible:border-primary-container focus-visible:ring-3 focus-visible:ring-primary-container/15',
        'aria-invalid:border-error-base aria-invalid:ring-error-base/15',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  )
}

export { Input }
