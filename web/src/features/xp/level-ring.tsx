import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

type LevelRingProps = {
  /** How much of the ring is filled, 0–100. */
  percent: number
  /** Outer width in pixels. */
  size: number
  thickness: number
  /** Fill the ring from empty, and pop its content in once it is full. */
  animated?: boolean
  className?: string
  children: ReactNode
}

/** The one symbol for levels: a ring filling up around the level's number. Decorative; say the level in text. */
export function LevelRing({ percent, size, thickness, animated = false, className, children }: LevelRingProps) {
  const circle = { cx: size / 2, cy: size / 2, r: (size - thickness) / 2, fill: 'none', strokeWidth: thickness }
  return (
    <span
      aria-hidden
      className={cn('relative flex shrink-0 items-center justify-center rounded-full bg-surface-pure', className)}
      style={{ width: size, height: size }}
    >
      <svg viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 size-full -rotate-90 overflow-visible">
        <circle {...circle} className="stroke-container-blue-soft" />
        {percent > 0 && (
          <circle
            {...circle}
            pathLength={100}
            strokeDasharray={`${percent} 100`}
            strokeLinecap="round"
            className={cn('stroke-primary-container', animated && 'motion-safe:animate-ring-fill')}
          />
        )}
      </svg>
      <span className={cn('relative', animated && 'motion-safe:animate-ring-pop')}>{children}</span>
    </span>
  )
}
