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
 * A story belongs to the UTC date of its `created_at`, which is how the backend
 * finds a day's story when the learner starts it. If a day has several stories,
 * the backend plays the earliest one, so that is the one the calendar shows.
 */
export function toCalendarStories(selections: StorySelection[]): CalendarStory[] {
  const byDate = new Map<string, CalendarStory>()
  const sorted = [...selections].sort((a, b) => a.created_at.localeCompare(b.created_at))

  for (const selection of sorted) {
    const date = selection.created_at.slice(0, 10)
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
