import type { CalendarStory, DayKind } from './types'

/** `YYYY-MM`, the format the calendar endpoint takes. */
export type MonthKey = string

const pad = (n: number) => String(n).padStart(2, '0')

export function toMonthKey(date: Date): MonthKey {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`
}

/** Local calendar date as `YYYY-MM-DD`. */
export function toDateKey(date: Date): string {
  return `${toMonthKey(date)}-${pad(date.getDate())}`
}

function parseMonth(month: MonthKey) {
  const [year, monthNumber] = month.split('-').map(Number)
  return { year, monthIndex: monthNumber - 1 }
}

export function shiftMonth(month: MonthKey, delta: number): MonthKey {
  const { year, monthIndex } = parseMonth(month)
  return toMonthKey(new Date(year, monthIndex + delta, 1))
}

export function daysInMonth(month: MonthKey): number {
  const { year, monthIndex } = parseMonth(month)
  return new Date(year, monthIndex + 1, 0).getDate()
}

export type GridCell = { dateKey: string; day: number; inMonth: boolean }

/** Whole Monday-first weeks covering `month`, padded with the neighbouring months' days. */
export function monthGrid(month: MonthKey): GridCell[] {
  const { year, monthIndex } = parseMonth(month)
  const leading = (new Date(year, monthIndex, 1).getDay() + 6) % 7
  const total = Math.ceil((leading + daysInMonth(month)) / 7) * 7

  return Array.from({ length: total }, (_, i) => {
    const date = new Date(year, monthIndex, 1 - leading + i)
    return { dateKey: toDateKey(date), day: date.getDate(), inMonth: date.getMonth() === monthIndex }
  })
}

export function dayKind(story: CalendarStory | undefined, dateKey: string, todayKey: string): DayKind {
  if (!story) return 'none'
  if (dateKey > todayKey) return 'locked'
  if (story.status === 'complete') return 'completed'
  if (story.status === 'active') return 'catch-up'
  return 'not-started'
}

/** 0–100, or null when the story hasn't been started. */
export function progressPercent(story: CalendarStory): number | null {
  if (story.status === 'complete') return 100
  if (story.current_story_state == null || story.total_story_states <= 0) return null
  return Math.round((story.current_story_state / story.total_story_states) * 100)
}

function dateFromKey(dateKey: string) {
  const [year, month, day] = dateKey.split('-').map(Number)
  return new Date(year, month - 1, day)
}

const monthTitleFormat = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' })
const shortDateFormat = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' })
const dayMonthFormat = new Intl.DateTimeFormat('en-GB', { month: 'long', day: 'numeric' })
const longDateFormat = new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric' })

export const formatMonthTitle = (month: MonthKey) => monthTitleFormat.format(dateFromKey(`${month}-01`))
export const formatShortDate = (dateKey: string) => shortDateFormat.format(dateFromKey(dateKey))
export const formatDayMonth = (dateKey: string) => dayMonthFormat.format(dateFromKey(dateKey))
export const formatLongDate = (dateKey: string) => longDateFormat.format(dateFromKey(dateKey))

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const finnishDateFormat = new Intl.DateTimeFormat('fi', { weekday: 'long', day: 'numeric', month: 'long' })

/** e.g. "Torstai • 24. Lokakuuta", as the Story Preview design writes it. */
export function formatFinnishDate(dateKey: string) {
  const parts = finnishDateFormat.formatToParts(dateFromKey(dateKey))
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? ''
  return `${capitalize(part('weekday'))} • ${part('day')}. ${capitalize(part('month'))}`
}
