import { ChevronRight, Clock, Play } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { MINUTES_PER_STORY_STATE } from './api'
import { formatShortDate, progressPercent } from './dates'
import type { CalendarStory } from './types'

type CatchUpListProps = {
  stories: CalendarStory[]
  onResume: (story: CalendarStory) => void
  onViewAll: () => void
}

function minutesLeft(story: CalendarStory) {
  const statesLeft = story.total_story_states - (story.current_story_state ?? 0)
  return Math.max(1, Math.round(statesLeft * MINUTES_PER_STORY_STATE))
}

function practiceLine(story: CalendarStory) {
  const parts = [
    story.grammarFocus?.[0] && `${story.grammarFocus[0]} practice`,
    story.vocabulary?.length && `Vocabulary: ${story.vocabulary.join(', ')}`,
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(' • ') : story.scenario
}

/** Past stories the learner started but didn't finish. */
export function CatchUpList({ stories, onResume, onViewAll }: CatchUpListProps) {
  if (stories.length === 0) return null

  return (
    <section aria-labelledby="catch-up-title" className="flex flex-col gap-space-sm pt-space-sm">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-space-sm">
          <h2 id="catch-up-title" className="text-body-lg font-semibold tracking-tight text-text-headline">
            Catch Up Stories
          </h2>
          <span className="rounded-full bg-container-blue-soft px-space-sm py-0.5 text-label-sm text-primary">
            {stories.length} pending
          </span>
        </div>
        <button
          type="button"
          onClick={onViewAll}
          className="flex cursor-pointer items-center gap-0.5 rounded-sm text-label-sm font-medium text-primary transition-colors outline-none hover:text-secondary focus-visible:ring-3 focus-visible:ring-primary-container/30"
        >
          View all
          <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>

      <ul className="flex flex-col gap-space-sm">
        {stories.map((story) => {
          const percent = progressPercent(story) ?? 0
          const left = minutesLeft(story)
          return (
            <li
              key={story.id}
              className="flex flex-col gap-2.5 rounded-md border border-border-subtle bg-surface-pure p-3.5 shadow-layer-1 transition-shadow hover:shadow-layer-2"
            >
              <div className="flex items-center justify-between gap-space-sm">
                <div className="flex items-center gap-space-sm">
                  <span className="text-label-sm font-medium text-text-muted">
                    {formatShortDate(story.date)}
                    {story.episode != null && ` • Episode ${story.episode}`}
                  </span>
                  <span
                    className={cn(
                      'rounded-full px-space-sm py-0.5 text-label-sm font-bold tracking-wide uppercase',
                      percent >= 50 ? 'bg-container-blue-subtle text-accent-electric' : 'bg-surface-muted text-text-muted',
                    )}
                  >
                    {percent}% done
                  </span>
                </div>
                <span className="flex shrink-0 items-center gap-1 text-label-sm font-normal text-text-muted">
                  <Clock className="size-3.5" aria-hidden />
                  {left}m left
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-body-lg font-bold text-text-headline">
                    {story.title}
                  </h3>
                  {story.englishTitle && <p className="truncate text-label-md font-medium text-primary">{story.englishTitle}</p>}
                  <p className="mt-space-xs truncate text-label-sm font-normal text-text-muted">{practiceLine(story)}</p>
                </div>
                <Button
                  size="sm"
                  className="h-9 bg-primary px-3.5 hover:bg-secondary"
                  aria-label={`Resume ${story.title}`}
                  onClick={() => onResume(story)}
                >
                  <Play className="size-4 fill-current" aria-hidden />
                  Resume
                </Button>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
