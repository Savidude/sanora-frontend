import { toCalendarStories } from './api'
import type { StorySelection } from './types'

const selection = (overrides: Partial<StorySelection>): StorySelection => ({
  id: 'a',
  created_at: '2026-11-22T21:04:27.314Z',
  scenario: 'The lighthouse beam stayed locked on a glass island.',
  title: '"Secrets of the Rusted Tower"',
  total_story_states: 63,
  story_object_path: '2026-11-22/a.json',
  status: 'active',
  current_story_state: 3,
  ...overrides,
})

describe('toCalendarStories', () => {
  it('maps the sample response from the API', () => {
    const [story] = toCalendarStories([
      selection({
        grammar_concepts: [
          { grammar_concept_code: 'action_verbs', identified: true },
          { grammar_concept_code: 'how_many_adjective', identified: false },
          { grammar_concept_code: 'pronoun_have_has', identified: true },
          { grammar_concept_code: 'brand_new_concept', identified: true },
        ],
      }),
    ])
    expect(story).toMatchObject({
      date: '2026-11-22',
      title: 'Secrets of the Rusted Tower',
      level: 'A1 Beginner',
      minutes: 63,
      coverImageUrl: expect.any(String),
      status: 'active',
      current_story_state: 3,
      grammarFocus: ['Action verbs', "Personal pronoun + (have/has)/(don't have/has)", 'Brand new concept'],
    })
  })

  it('keeps the earliest story of a day, as the backend does when one is started', () => {
    const stories = toCalendarStories([
      selection({ id: 'later', created_at: '2026-11-22T22:00:00Z' }),
      selection({ id: 'earlier', created_at: '2026-11-22T08:00:00Z' }),
      selection({ id: 'other-day', created_at: '2026-11-21T08:00:00Z' }),
    ])
    expect(stories.map((story) => story.id)).toEqual(['other-day', 'earlier'])
  })

  it('copes with a response without grammar concepts', () => {
    expect(toCalendarStories([selection({ grammar_concepts: undefined })])[0].grammarFocus).toEqual([])
  })
})
