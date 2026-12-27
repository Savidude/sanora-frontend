import { useQuery } from '@tanstack/react-query'
import { getRouteApi, useNavigate } from '@tanstack/react-router'
import { CalendarX2, Lightbulb, Menu, RotateCw } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { AccountMenu } from '@/components/account-menu'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { savedSession } from '@/features/episode/saved-sessions'
import { xpQuery } from '@/features/xp/api'
import { LevelIndicator } from '@/features/xp/level-indicator'
import { useLevelUp } from '@/features/xp/level-up'
import { LevelUpPopup } from '@/features/xp/level-up-popup'
import { StoryPreviewSheet } from '@/features/story-preview/story-preview-sheet'
import { calendarQuery } from './api'
import { CatchUpList } from './catch-up-list'
import { dayKind, formatMonthTitle, shiftMonth, toDateKey, type MonthKey } from './dates'
import { FeaturedStoryCard } from './featured-story-card'
import { MonthCalendar } from './month-calendar'
import type { CalendarStory } from './types'

const route = getRouteApi('/_authenticated/')
const NO_STORIES: CalendarStory[] = []

/** Today if it's in the month, otherwise the first unfinished story, otherwise the first story. */
function defaultSelection(stories: CalendarStory[], todayKey: string): string | null {
  const playable = stories.filter((story) => story.date <= todayKey)
  return (
    playable.find((story) => story.date === todayKey)?.date ??
    playable.find((story) => story.status !== 'complete')?.date ??
    playable[0]?.date ??
    null
  )
}

/** Any story up to today can be previewed: not started, in progress or completed. */
function canPreview(story: CalendarStory, todayKey: string) {
  return story.date <= todayKey
}

// The full catch-up list isn't built yet.
function viewAllCatchUp() {}

export function CalendarPage() {
  const user = route.useLoaderData()
  const navigate = useNavigate()
  const [todayKey] = useState(() => toDateKey(new Date()))
  const currentMonth = todayKey.slice(0, 7)
  const [month, setMonth] = useState<MonthKey>(currentMonth)
  const [previewStory, setPreviewStory] = useState<CalendarStory>()

  const calendar = useQuery(calendarQuery(month))
  // The calendar works without it: if XP can't be loaded, the level just isn't shown.
  const xp = useQuery(xpQuery()).data
  const { leveledUp, celebrate } = useLevelUp(xp?.level.number)
  const stories = calendar.data ?? NO_STORIES
  const storiesByDate = useMemo(() => new Map(stories.map((story) => [story.date, story])), [stories])
  const [selection, setSelection] = useState<{ month: MonthKey; date: string | null }>()
  const selectedDate = selection?.month === month ? selection.date : defaultSelection(stories, todayKey)
  const selectedStory = selectedDate ? storiesByDate.get(selectedDate) : undefined

  function openStory(story: CalendarStory) {
    if (canPreview(story, todayKey)) setPreviewStory(story)
  }

  function playStory(story: CalendarStory) {
    // A story in progress carries on from its session's history; others start afresh.
    const session = story.status === 'active' ? (story.session_id ?? savedSession(story.date)) : undefined
    void navigate({ to: '/story/$date', params: { date: story.date }, search: session ? { session } : {} })
  }

  function restartStory(story: CalendarStory) {
    // No session in the URL starts the story afresh.
    void navigate({ to: '/story/$date', params: { date: story.date }, search: {} })
  }

  function reviewStory(story: CalendarStory) {
    // Reopens the finished conversation from its history, read from the beginning.
    const session = story.session_id ?? savedSession(story.date)
    if (session) void navigate({ to: '/story/$date', params: { date: story.date }, search: { session } })
  }

  const catchUp = stories
    .filter((story) => story.date < todayKey && story.status === 'active')
    .reverse()

  return (
    <div className="flex min-h-dvh flex-col bg-surface-pure">
      <PageHeader
        title="Daily Story Selection"
        leading={
          // No navigation drawer yet; shown to match the design.
          <button
            type="button"
            aria-label="Open navigation menu"
            aria-disabled="true"
            className="-ml-2.5 flex size-11 shrink-0 cursor-default items-center justify-center rounded text-text-headline outline-none focus-visible:ring-3 focus-visible:ring-primary-container/30"
          >
            <Menu className="size-6" aria-hidden />
          </button>
        }
        actions={
          <>
            {xp && <LevelIndicator xp={xp} />}
            <AccountMenu name={user.signInDetails?.loginId ?? user.username} />
          </>
        }
      />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-space-md px-gutter-mobile pt-[calc(4rem+env(safe-area-inset-top))] pb-[calc(2rem+env(safe-area-inset-bottom))]">
        <MonthCalendar
          month={month}
          todayKey={todayKey}
          storiesByDate={storiesByDate}
          selectedDate={selectedDate}
          onSelectDate={(date) => setSelection({ month, date })}
          onOpenDate={(date) => {
            setSelection({ month, date })
            const story = storiesByDate.get(date)
            if (story) openStory(story)
          }}
          onChangeMonth={(delta) => setMonth((current) => shiftMonth(current, delta))}
          loading={calendar.isPending}
        />

        <p className="flex items-center gap-space-sm rounded bg-container-blue-subtle p-3 text-label-sm text-text-body">
          <Lightbulb className="size-5 shrink-0 text-primary" aria-hidden />
          Tap any past date to preview its narrative synopsis, vocabulary drops, and dialogues.
        </p>

        {calendar.isPending ? (
          <FeaturedStorySkeleton />
        ) : calendar.isError ? (
          <StatusCard
            title="Couldn't load this month's stories"
            detail={calendar.error.message}
            action={
              <Button variant="secondary" size="sm" onClick={() => void calendar.refetch()} disabled={calendar.isFetching}>
                <RotateCw className="size-4" aria-hidden />
                Try again
              </Button>
            }
          />
        ) : stories.length === 0 ? (
          <StatusCard title={`No stories in ${formatMonthTitle(month)}`} detail="Stories appear here day by day. Check back soon." />
        ) : (
          selectedStory && (
          <FeaturedStoryCard
            key={selectedStory.id}
            story={selectedStory}
            kind={dayKind(selectedStory, selectedStory.date, todayKey)}
            isToday={selectedStory.date === todayKey}
            onOpen={openStory}
          />
          )
        )}

        <CatchUpList stories={catchUp} onResume={openStory} onViewAll={viewAllCatchUp} />
      </main>
      <StoryPreviewSheet story={previewStory} onClose={() => setPreviewStory(undefined)} onPlay={playStory} onReview={reviewStory} onRestart={restartStory} />
      {xp && leveledUp && <LevelUpPopup level={xp.level} onClose={() => celebrate(xp.level.number)} />}
    </div>
  )
}

function StatusCard({ title, detail, action }: { title: string; detail: string; action?: ReactNode }) {
  return (
    <section role="status" className="flex flex-col items-center gap-space-sm rounded-md bg-surface-subtle p-space-lg text-center">
      <CalendarX2 className="size-6 text-text-muted" aria-hidden />
      <h2 className="text-body-lg font-semibold text-text-headline">{title}</h2>
      <p className="text-body-md text-text-muted">{detail}</p>
      {action}
    </section>
  )
}

function FeaturedStorySkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-space-md rounded-md bg-surface-pure p-space-md shadow-layer-2 motion-safe:animate-pulse">
      <div className="h-5 w-40 rounded-full bg-surface-muted" />
      <div className="flex items-center gap-space-md">
        <div className="size-20 shrink-0 rounded-md bg-surface-muted" />
        <div className="flex flex-1 flex-col gap-space-sm">
          <div className="h-6 w-3/4 rounded bg-surface-muted" />
          <div className="h-3 w-full rounded bg-surface-muted" />
        </div>
      </div>
      <div className="h-12 rounded bg-surface-muted" />
    </div>
  )
}
