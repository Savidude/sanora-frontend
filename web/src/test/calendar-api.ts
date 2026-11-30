import type { StorySelection } from '@/features/calendar/types'

const CONCEPTS = [
  'action_verbs',
  'adjective_locative_case',
  'combining_two_verbs',
  'comitative_case',
  'demonstrative_pronouns',
  'direction_of_movement',
  'imperative_form',
  'locative_cases',
  'negative_sentences',
  'personal_pronouns',
  'plural',
  'possessive_case',
  'prepositions_of_place',
  'simple_past_tense',
  'to_be_verbs',
]

/**
 * A month of stories shaped like `GET /api/v1/daily/select/calendar/{month}`.
 * Before `today`: every 8th day is in progress, every 11th not started, the rest complete.
 * Today and later are not started. Today's story is "The Mystery of the Shadow".
 */
export function calendarResponse(month: string, today: string): StorySelection[] {
  const days = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate()
  return Array.from({ length: days }, (_, i) => {
    const day = i + 1
    const date = `${month}-${String(day).padStart(2, '0')}`
    const status = date >= today ? 'inactive' : day % 8 === 0 ? 'active' : day % 11 === 0 ? 'inactive' : 'complete'
    const isToday = date === today
    return {
      id: `story-${date}`,
      created_at: `${date}T21:04:27.314Z`,
      title: isToday ? '"The Mystery of the Shadow"' : `"Story for ${date}"`,
      scenario: isToday
        ? 'You arrive at a cozy café in Punavuori, Helsinki on a rainy autumn afternoon.'
        : `Something happens on ${date}.`,
      total_story_states: 12,
      story_object_path: `${date}/story-${date}.json`,
      status,
      current_story_state: status === 'active' ? 3 * ((day % 3) + 1) : status === 'complete' ? 12 : null,
      grammar_concepts: [
        ...CONCEPTS.map((code) => ({ grammar_concept_code: code, identified: true })),
        { grammar_concept_code: 'where_to_where_from', identified: false },
      ],
    }
  })
}

/** Answers calendar requests with `calendarResponse`; other requests fail. */
export function mockCalendarApi(today: string) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input)
    const month = /calendar\/(\d{4}-\d{2})$/.exec(url)?.[1]
    if (!month) return new Response('Not found', { status: 404 })
    return Response.json(calendarResponse(month, today))
  })
}
