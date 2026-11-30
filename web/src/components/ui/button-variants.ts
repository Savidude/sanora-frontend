import { cva } from 'class-variance-authority'

export const buttonVariants = cva(
  'inline-flex shrink-0 cursor-pointer items-center justify-center gap-space-xs whitespace-nowrap text-label-md transition-all duration-150 outline-none select-none focus-visible:ring-3 focus-visible:ring-primary-container/30 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        // DESIGN.md "Primary (Story Decision / Continue)"
        primary: 'bg-primary-container text-on-primary shadow-layer-1 hover:bg-secondary',
        // DESIGN.md "Secondary (Alternative Dialogue Choice)"
        secondary:
          'border border-border-subtle bg-surface-pure text-text-body shadow-layer-1 hover:border-container-blue-soft hover:bg-container-blue-subtle',
        // DESIGN.md "Tertiary / Ghost"
        ghost: 'bg-transparent text-primary-container hover:bg-container-blue-subtle',
      },
      size: {
        default: 'h-12 rounded px-space-md',
        sm: 'h-11 rounded px-space-md',
        icon: 'size-8 rounded-full',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'default',
    },
  },
)
