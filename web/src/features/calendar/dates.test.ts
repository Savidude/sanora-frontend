import { dayKind, monthGrid, progressPercent, shiftMonth } from './dates'
import type { CalendarStory } from './types'

const story = (overrides: Partial<CalendarStory>): CalendarStory => ({
  id: 's',
  created_at: '',
  date: '2026-11-10',
  scenario: '',
  title: '',
  total_story_states: 10,
  story_object_path: '',
  status: 'inactive',
  current_story_state: null,
  ...overrides,
})

describe('monthGrid', () => {
  it('pads to whole Monday-first weeks', () => {
    // November 2026 starts on a Sunday and ends on a Monday.
    const grid = monthGrid('2026-11')
    expect(grid).toHaveLength(42)
    expect(grid[0]).toEqual({ dateKey: '2026-10-26', day: 26, inMonth: false })
    expect(grid[6]).toEqual({ dateKey: '2026-11-01', day: 1, inMonth: true })
    expect(grid.filter((cell) => cell.inMonth)).toHaveLength(30)
    expect(grid.at(-1)?.dateKey).toBe('2026-12-06')
  })

  it('needs no padding when the month starts on a Monday', () => {
    const grid = monthGrid('2027-02')
    expect(grid[0].dateKey).toBe('2027-02-01')
    expect(grid).toHaveLength(28)
  })
})

describe('shiftMonth', () => {
  it('crosses year boundaries', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
  })
})

describe('dayKind', () => {
  const today = '2026-11-28'
  it.each([
    [undefined, '2026-11-10', 'none'],
    [story({ status: 'complete' }), '2026-11-29', 'locked'],
    [story({ status: 'complete' }), '2026-11-10', 'completed'],
    [story({ status: 'active' }), '2026-11-10', 'catch-up'],
    [story({ status: 'inactive' }), '2026-11-28', 'not-started'],
  ] as const)('%# → %s', (value, date, expected) => {
    expect(dayKind(value, date, today)).toBe(expected)
  })
})

describe('progressPercent', () => {
  it('reports progress through the story states', () => {
    expect(progressPercent(story({ status: 'active', current_story_state: 6 }))).toBe(60)
    expect(progressPercent(story({ status: 'complete' }))).toBe(100)
    expect(progressPercent(story({}))).toBeNull()
  })
})
