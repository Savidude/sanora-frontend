import { BookOpen } from 'lucide-react'

export function AppHeader() {
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-border-subtle bg-surface-pure/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
      <div className="flex h-16 items-center justify-center px-gutter-mobile">
        <div className="flex items-center gap-space-sm">
          <div className="flex size-7 items-center justify-center rounded bg-primary-container text-on-primary">
            <BookOpen className="size-4" aria-hidden />
          </div>
          <span className="text-headline-md text-text-headline">Sanora</span>
        </div>
      </div>
    </header>
  )
}
