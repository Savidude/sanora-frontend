import { BookOpenText, ChevronDown, ChevronRight, Headphones, Info, Timer } from 'lucide-react'
import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { formatShortDate, progressPercent } from './dates'
import type { CalendarStory, DayKind } from './types'

const VISIBLE_GRAMMAR = 4
// The design marks the first concepts as the story's main focus.
const KEY_GRAMMAR = 2

function badgeFor(kind: DayKind, isToday: boolean, story: CalendarStory) {
  if (isToday && kind !== 'completed') return { text: "Today's Mission", className: 'bg-container-blue-soft text-primary' }
  if (kind === 'completed') return { text: 'Completed • Replay', className: 'bg-success-container text-success-base' }
  if (kind === 'catch-up') return { text: `Catch up • ${progressPercent(story)}%`, className: 'bg-container-blue-subtle text-accent-electric' }
  return { text: 'Available • Catch up', className: 'bg-surface-muted text-text-muted' }
}

type FeaturedStoryCardProps = {
  story: CalendarStory
  kind: DayKind
  isToday: boolean
  onOpen: (story: CalendarStory) => void
}

export function FeaturedStoryCard({ story, kind, isToday, onOpen }: FeaturedStoryCardProps) {
  const badge = badgeFor(kind, isToday, story)
  const titleId = useId()
  const grammar = story.grammarFocus ?? []

  return (
    <article aria-labelledby={titleId} className="flex flex-col gap-space-md rounded-md bg-surface-pure p-space-md shadow-layer-2">
      <div className="flex items-start justify-between gap-space-sm">
        <div className="flex flex-wrap items-center gap-space-sm">
          <span className={cn('rounded-full px-space-sm py-0.5 text-label-sm font-bold tracking-wider uppercase', badge.className)}>
            {badge.text}
          </span>
          <span className="text-label-sm font-medium text-text-muted">
            {formatShortDate(story.date)}
            {story.episode != null && ` • Episode ${story.episode}`}
          </span>
        </div>
        {story.minutes != null && (
          <span className="flex shrink-0 items-center gap-1 rounded-full bg-surface-muted px-space-sm py-0.5 text-label-sm font-medium text-text-muted">
            <Timer className="size-3.5" aria-hidden />~{story.minutes} min
          </span>
        )}
      </div>

      <div className="flex items-center gap-space-md">
        <Cover src={story.coverImageUrl} />
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 id={titleId} className="truncate text-headline-md text-text-headline">
            {story.title}
          </h2>
          <p className="mt-space-xs line-clamp-1 text-label-sm font-medium text-text-muted">{story.scenario}</p>
        </div>
      </div>

      {grammar.length > 0 && <GrammarFocus items={grammar} />}

      <Button className="w-full bg-primary shadow-layer-2 hover:bg-secondary" onClick={() => onOpen(story)}>
        <Info className="size-5" aria-hidden />
        See Story Details &amp; Objectives
        <ChevronRight className="size-4.5" aria-hidden />
      </Button>
    </article>
  )
}

function Cover({ src }: { src?: string }) {
  return (
    <div aria-hidden className="relative size-20 shrink-0 overflow-hidden rounded-md bg-linear-to-br from-accent-electric to-primary shadow-layer-1">
      {src ? (
        <img src={src} alt="" className="size-full object-cover" />
      ) : (
        <BookOpenText className="absolute inset-0 m-auto size-8 text-on-primary" />
      )}
      <div className="absolute inset-0 bg-linear-to-t from-text-headline/60 to-transparent" />
      <span className="absolute right-1 bottom-1 flex size-6 items-center justify-center rounded-full bg-primary/90 text-on-primary">
        <Headphones className="size-3.5" />
      </span>
    </div>
  )
}

function GrammarFocus({ items }: { items: string[] }) {
  const [expanded, setExpanded] = useState(false)
  const moreId = useId()
  const hidden = items.length - VISIBLE_GRAMMAR

  return (
    <div className="flex flex-col gap-space-sm border-t border-border-subtle/60 pt-space-xs">
      <div className="flex items-center gap-1.5">
        <BookOpenText className="size-4 text-primary" aria-hidden />
        <h3 className="text-label-md text-text-headline">Grammar Focus</h3>
        <span className="rounded-full bg-container-blue-soft px-space-sm text-label-sm font-bold text-primary">
          {items.length} concepts
        </span>
      </div>
      <ul className="flex flex-wrap items-center gap-1.5">
        {items.slice(0, VISIBLE_GRAMMAR).map((item, index) => (
          <li
            key={item}
            className="flex items-center gap-1 rounded-full border border-border-subtle bg-container-blue-subtle px-2.5 py-1 text-label-sm font-medium text-primary"
          >
            {index < KEY_GRAMMAR && <span className="size-1.5 rounded-full bg-primary" aria-hidden />}
            {item}
          </li>
        ))}
        {hidden > 0 && (
          <li>
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={moreId}
              onClick={() => setExpanded((value) => !value)}
              className="flex cursor-pointer items-center gap-1 rounded-full border border-border-subtle bg-surface-muted px-2.5 py-1 text-label-sm text-text-muted transition-colors outline-none hover:bg-container-blue-soft hover:text-primary focus-visible:ring-3 focus-visible:ring-primary-container/30"
            >
              +{hidden} more
              <ChevronDown className={cn('size-3.5 transition-transform', expanded && 'rotate-180')} aria-hidden />
            </button>
          </li>
        )}
      </ul>
      {hidden > 0 && (
        <ul id={moreId} hidden={!expanded} className="flex flex-wrap gap-1.5 rounded border border-border-subtle bg-surface-subtle p-2.5">
          {items.slice(VISIBLE_GRAMMAR).map((item) => (
            <li key={item} className="rounded-full border border-border-subtle bg-surface-pure px-2 py-0.5 text-label-sm font-normal text-text-body">
              {item}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
