/** Mirrors `StorySelection` in ../sanora (v1/models/story_selection.py). */
export type StoryProgressStatus = 'active' | 'complete' | 'inactive'

export type StoryGrammarConcept = {
  grammar_concept_code: string
  /** True when the story designer worked this concept into the story. */
  identified: boolean
}

export type StorySelection = {
  id: string
  created_at: string
  scenario: string
  title: string
  total_story_states: number
  story_object_path: string
  status: StoryProgressStatus
  current_story_state?: number | null
  grammar_concepts?: StoryGrammarConcept[]
  /**
   * The learner's session for this story, to resume it from its history. Not
   * sent by the API yet; until it is, the app remembers the sessions it starts.
   */
  session_id?: string | null
}

/**
 * What the calendar screen renders. The fields beyond `StorySelection` are in
 * the design but not yet in the API, so only the placeholder data fills them.
 */
export type CalendarStory = StorySelection & {
  /** The story's calendar day, `YYYY-MM-DD`. */
  date: string
  englishTitle?: string
  episode?: number
  minutes?: number
  grammarFocus?: string[]
  vocabulary?: string[]
  coverImageUrl?: string
  /** CEFR level label, e.g. "A1 Beginner". */
  level?: string
}

/** How a day looks on the calendar. */
export type DayKind = 'completed' | 'catch-up' | 'not-started' | 'locked' | 'none'
