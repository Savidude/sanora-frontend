import type { ReactNode } from 'react'

/** Fixed top bar for signed-in screens: optional leading control and title on the left, actions on the right. */
export function PageHeader({ title, leading, actions }: { title: string; leading?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="fixed inset-x-0 top-0 z-40 bg-surface-pure/85 pt-[env(safe-area-inset-top)] shadow-layer-1 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-2xl items-center justify-between gap-space-sm px-gutter-mobile">
        <div className="flex min-w-0 items-center gap-space-sm">
          {leading}
          <h1 className="truncate text-story-narrative font-semibold tracking-tight text-text-headline">{title}</h1>
        </div>
        {actions && <div className="flex shrink-0 items-center gap-space-xs">{actions}</div>}
      </div>
    </header>
  )
}
