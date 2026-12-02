import { queryOptions } from '@tanstack/react-query'
import cafeCover from '@/assets/story-cover-cafe.jpg'
import harbourCover from '@/assets/story-cover-harbour.jpg'
import { apiRequest } from '@/lib/api'
import type { MonthKey } from './dates'
import { grammarConceptName } from './grammar-concepts'
import type { CalendarStory, StorySelection } from './types'

// Stand-ins until the API returns these for each story.
const PLACEHOLDER_LEVEL = 'A1 Beginner'
const PLACEHOLDER_COVERS = [harbourCover, cafeCover]
/** Assumed pace for durations: one story state takes about a minute. */
export const MINUTES_PER_STORY_STATE = 1

/** Titles sometimes arrive wrapped in quotes, e.g. `"\"Secrets of the Rusted Tower\""`. */
function cleanTitle(title: string) {
  return title.trim().replace(/^["“”']+|["“”']+$/g, '').trim()
}

/**
 * `created_at` is a UTC timestamp, but the backend files each story under the
 * Helsinki calendar day it was created on (the daily story is generated at
 * midnight Helsinki time, which is the previous day in UTC).
 */
const STORY_TIME_ZONE = 'Europe/Helsinki'
// The `en-CA` locale formats dates as `YYYY-MM-DD`.
const storyDayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: STORY_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** The Helsinki calendar day, `YYYY-MM-DD`, that a `created_at` timestamp falls on. */
export function storyDateFromCreatedAt(createdAt: string): string {
  return storyDayFormat.format(new Date(createdAt))
}

/**
 * A story belongs to the Helsinki day of its `created_at`, which is how the
 * backend finds a day's story when the learner starts it. If a day has several
 * stories, the backend plays the earliest one, so that is the one the calendar shows.
 */
export function toCalendarStories(selections: StorySelection[]): CalendarStory[] {
  const byDate = new Map<string, CalendarStory>()
  const sorted = [...selections].sort((a, b) => a.created_at.localeCompare(b.created_at))

  for (const selection of sorted) {
    const date = storyDateFromCreatedAt(selection.created_at)
    if (byDate.has(date)) continue
    byDate.set(date, {
      ...selection,
      date,
      title: cleanTitle(selection.title),
      level: PLACEHOLDER_LEVEL,
      minutes: selection.total_story_states * MINUTES_PER_STORY_STATE,
      coverImageUrl: PLACEHOLDER_COVERS[Number(date.slice(8, 10)) % PLACEHOLDER_COVERS.length],
      // `identified` means the story designer worked the concept into this story.
      grammarFocus: (selection.grammar_concepts ?? [])
        .filter((concept) => concept.identified)
        .map((concept) => grammarConceptName(concept.grammar_concept_code)),
    })
  }

  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))
}

export function calendarQuery(month: MonthKey) {
  return queryOptions({
    queryKey: ['calendar', month],
    queryFn: async ({ signal }) =>
      toCalendarStories(await apiRequest<StorySelection[]>(`api/v1/daily/select/calendar/${month}`, { signal })),
  })
}
