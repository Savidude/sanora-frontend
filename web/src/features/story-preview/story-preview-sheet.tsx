import {
  ArrowLeft,
  ArrowRight,
  BookOpenText,
  ChartNoAxesColumn,
  CircleCheck,
  CircleEllipsis,
  Clock,
  Compass,
  Medal,
  MessageSquareText,
  Play,
  RefreshCw,
  RotateCcw,
  X,
} from 'lucide-react'
import * as Dialog from '@radix-ui/react-dialog'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { formatFinnishDate, progressPercent } from '@/features/calendar/dates'
import type { CalendarStory } from '@/features/calendar/types'
import { savedSession } from '@/features/episode/saved-sessions'

type StoryPreviewSheetProps = {
  story: CalendarStory | undefined
  onClose: () => void
  /** Start a new story, continue one in progress, or replay a completed one. */
  onPlay: (story: CalendarStory) => void
  /** Look back over a completed story's conversation. */
  onReview: (story: CalendarStory) => void
  /** Throw away the progress of a story in progress and start it again. */
  onRestart: (story: CalendarStory) => void
}

/**
 * `Daily Story Selection - Story Preview`, with its `(In Progress)` and
 * `(Completed)` variants, picked from the story's progress status.
 */
export function StoryPreviewSheet({ story, onClose, onPlay, onReview, onRestart }: StoryPreviewSheetProps) {
  return (
    <Sheet open={story != null} onOpenChange={(open) => !open && onClose()}>
      {story && (
        <SheetContent>
          <Banner story={story} />

          <div className="flex flex-col gap-space-md p-space-md">
            <div className="flex flex-col gap-space-xs">
              <SheetTitle className="text-headline-lg text-text-headline">{story.title}</SheetTitle>
              <MetadataPills story={story} />
            </div>

            {story.status === 'complete' && <CompletedSummary story={story} />}

            <section aria-labelledby="setting-title" className="flex flex-col gap-space-sm rounded-md bg-surface-subtle p-space-md">
              <h3 id="setting-title" className="flex items-center gap-1.5 text-label-md text-text-headline">
                <Compass className="size-4.5 text-primary" aria-hidden />
                Setting &amp; Situation
              </h3>
              <SheetDescription className="text-story-narrative text-text-body">{story.scenario}</SheetDescription>
            </section>

            {story.status === 'active' && <StoryProgress story={story} />}

            <div className="flex flex-col gap-space-sm pt-space-xs">
              <PlayButton story={story} onPlay={onPlay} />
              {story.status === 'active' && <RestartControl story={story} onRestart={onRestart} />}
              {story.status === 'complete' && (story.session_id ?? savedSession(story.date)) && (
                <Button
                  variant="secondary"
                  size="sm"
                  className="w-full bg-surface-subtle text-text-headline shadow-none hover:bg-container-blue-soft"
                  onClick={() => onReview(story)}
                >
                  <MessageSquareText className="size-4.5 text-primary" aria-hidden />
                  Review Conversation
                </Button>
              )}
              <SheetClose asChild>
                <Button variant="ghost" className="h-auto w-full py-2.5 text-text-muted hover:bg-surface-subtle hover:text-text-headline">
                  <ArrowLeft className="size-4.5" aria-hidden />
                  Back to Calendar
                </Button>
              </SheetClose>
            </div>
          </div>
        </SheetContent>
      )}
    </Sheet>
  )
}

function RestartControl({ story, onRestart }: { story: CalendarStory; onRestart: (story: CalendarStory) => void }) {
  const [confirming, setConfirming] = useState(false)

  return (
    <Dialog.Root open={confirming} onOpenChange={setConfirming}>
      <Dialog.Trigger asChild>
        <Button
          variant="secondary"
          size="sm"
          className="w-full bg-surface-subtle text-text-headline shadow-none hover:bg-container-blue-soft"
        >
          <RotateCcw className="size-4.5 text-primary" aria-hidden />
          Restart Story
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-text-headline/40 backdrop-blur-[1.5px] motion-safe:data-[state=open]:animate-fade-in" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-40 flex w-[calc(100%-3rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 flex-col gap-space-md rounded-md bg-surface-pure p-space-md shadow-layer-3 outline-none">
          <div className="flex flex-col gap-space-xs">
            <Dialog.Title className="text-headline-md text-text-headline">Restart this story?</Dialog.Title>
            <Dialog.Description className="text-body-md text-text-muted">
              You'll go back to the beginning and your current progress will no longer be shown.
            </Dialog.Description>
          </div>
          <div className="flex gap-space-sm">
            <Dialog.Close asChild>
              <Button variant="secondary" size="sm" className="flex-1">
                Keep Progress
              </Button>
            </Dialog.Close>
            <Button size="sm" className="flex-1" onClick={() => onRestart(story)}>
              Yes, Restart
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

const PLAY_ACTION = {
  inactive: { label: 'Start Story Roleplay', leading: null, trailing: ArrowRight },
  active: { label: 'Continue Story Roleplay', leading: null, trailing: Play },
  complete: { label: 'Replay Story', leading: RotateCcw, trailing: null },
} as const

function PlayButton({ story, onPlay }: { story: CalendarStory; onPlay: (story: CalendarStory) => void }) {
  const { label, leading: Leading, trailing: Trailing } = PLAY_ACTION[story.status]
  return (
    <Button className="w-full shadow-layer-2" onClick={() => onPlay(story)}>
      {Leading && <Leading className="size-4.5" aria-hidden />}
      {label}
      {Trailing && <Trailing className="size-4.5" aria-hidden />}
    </Button>
  )
}

function MetadataPills({ story }: { story: CalendarStory }) {
  const concepts = story.grammarFocus?.length ?? 0

  return (
    <ul className="flex flex-wrap items-center gap-1.5 pt-1 text-label-sm">
      {story.status === 'active' && (
        <li className="flex items-center gap-1 rounded-full border border-pending-border bg-pending-container px-2.5 py-1 text-pending-text">
          <CircleEllipsis className="size-4 text-pending-base" aria-hidden />
          In Progress • {progressPercent(story) ?? 0}%
        </li>
      )}
      {story.level && (
        <li className="flex items-center gap-1 rounded-full bg-surface-subtle px-2.5 py-1 text-text-headline">
          <ChartNoAxesColumn className="size-4 text-primary" aria-hidden />
          {story.level}
        </li>
      )}
      {story.minutes != null && (
        <li className="flex items-center gap-1 rounded-full bg-surface-subtle px-2.5 py-1 text-text-headline">
          <Clock className="size-3.5 text-text-muted" aria-hidden />~{story.minutes} min
        </li>
      )}
      {concepts > 0 && (
        <li className="flex items-center gap-1 rounded-full bg-container-blue-subtle px-2.5 py-1 text-primary">
          <BookOpenText className="size-4" aria-hidden />
          {concepts} Grammar Concepts
        </li>
      )}
    </ul>
  )
}

function CompletedSummary({ story }: { story: CalendarStory }) {
  return (
    <div className="flex items-center gap-2.5 rounded-md border border-border-subtle bg-container-blue-subtle p-3">
      <div className="flex size-9 shrink-0 items-center justify-center rounded bg-surface-pure text-primary shadow-layer-1">
        <Medal className="size-5" aria-hidden />
      </div>
      <div className="flex flex-col">
        <p className="text-label-md text-text-headline">Story Completed</p>
        <p className="text-label-sm font-normal text-text-muted">{story.total_story_states} Turns Complete</p>
      </div>
    </div>
  )
}

function StoryProgress({ story }: { story: CalendarStory }) {
  const percent = progressPercent(story) ?? 0

  return (
    <section aria-labelledby="progress-title" className="flex flex-col gap-2.5 rounded-md border border-border-subtle bg-surface-subtle p-space-md">
      <div className="flex items-center justify-between">
        <h3 id="progress-title" className="flex items-center gap-1.5 text-label-md text-text-headline">
          <RefreshCw className="size-4.5 text-primary" aria-hidden />
          Story Progress
        </h3>
        <span className="text-label-sm text-primary">{percent}% Completed</span>
      </div>
      <div
        role="progressbar"
        aria-labelledby="progress-title"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-2 w-full overflow-hidden rounded-full bg-surface-container"
      >
        <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
      </div>
      <p className="text-label-sm font-medium text-text-muted">
        Turn {story.current_story_state ?? 0} of {story.total_story_states} completed
      </p>
    </section>
  )
}

function Banner({ story }: { story: CalendarStory }) {
  return (
    <div data-sheet-drag className="relative h-44 w-full shrink-0 cursor-grab touch-none overflow-hidden active:cursor-grabbing bg-linear-to-br from-accent-electric to-primary">
      {story.coverImageUrl ? (
        <img src={story.coverImageUrl} alt="" className="size-full object-cover" />
      ) : (
        <BookOpenText className="absolute inset-0 m-auto size-12 text-on-primary/80" aria-hidden />
      )}
      <div aria-hidden className="absolute inset-0 bg-linear-to-t from-text-headline/80 via-text-headline/20 to-transparent" />
      <div className="absolute top-3 right-14 left-3 flex flex-wrap items-center gap-1.5 text-label-sm">
        <p lang="fi" className="flex items-center gap-1.5 rounded-full bg-surface-pure/90 px-2.5 py-1 text-text-headline shadow-layer-1 backdrop-blur-md">
          <span className="size-2 rounded-full bg-accent-electric motion-safe:animate-pulse" aria-hidden />
          <time dateTime={story.date}>{formatFinnishDate(story.date)}</time>
        </p>
        {story.status === 'complete' && (
          <p className="flex items-center gap-1 rounded-full border border-border-subtle bg-success-container/95 px-2.5 py-1 text-success-base shadow-layer-1 backdrop-blur-md">
            <CircleCheck className="size-3.5" aria-hidden />
            Completed
          </p>
        )}
      </div>
      <SheetClose
        aria-label="Close preview"
        className="absolute top-3 right-3 flex size-8 cursor-pointer items-center justify-center rounded-full bg-surface-pure/90 text-text-headline shadow-layer-1 backdrop-blur-md transition-all outline-none hover:bg-surface-pure focus-visible:ring-3 focus-visible:ring-primary-container/30 active:scale-95"
      >
        <X className="size-4.5" aria-hidden />
      </SheetClose>
    </div>
  )
}
