import { CalendarDays, ChevronLeft, ChevronRight, CircleCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { dayKind, formatLongDate, formatMonthTitle, monthGrid, type MonthKey } from './dates'
import type { CalendarStory, DayKind } from './types'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const KIND_LABEL: Record<DayKind, string> = {
  completed: 'completed',
  'catch-up': 'in progress',
  'not-started': 'not started',
  locked: 'not yet available',
  none: 'no story',
}

type MonthCalendarProps = {
  month: MonthKey
  todayKey: string
  storiesByDate: Map<string, CalendarStory>
  selectedDate: string | null
  onSelectDate: (dateKey: string) => void
  /** Double-click on a day: open its story details. */
  onOpenDate: (dateKey: string) => void
  onChangeMonth: (delta: number) => void
  /** The month's stories are still loading: days show without markers and can't be picked yet. */
  loading?: boolean
}

export function MonthCalendar({
  month,
  todayKey,
  storiesByDate,
  selectedDate,
  onSelectDate,
  onOpenDate,
  onChangeMonth,
  loading = false,
}: MonthCalendarProps) {
  const title = formatMonthTitle(month)

  return (
    <section
      aria-labelledby="calendar-title"
      aria-busy={loading}
      className="flex flex-col gap-space-md rounded-md bg-surface-pure p-space-md shadow-layer-1"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-space-sm">
          <CalendarDays className="size-5 text-primary" aria-hidden />
          <h2 id="calendar-title" aria-live="polite" className="text-headline-md text-text-headline">
            {title}
          </h2>
        </div>
        <div className="flex items-center">
          <Button variant="ghost" size="icon" className="size-10 text-text-muted" aria-label="Previous month" onClick={() => onChangeMonth(-1)}>
            <ChevronLeft className="size-5" aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-10 text-text-muted"
            aria-label="Next month"
            onClick={() => onChangeMonth(1)}
          >
            <ChevronRight className="size-5" aria-hidden />
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-space-sm">
        <div aria-hidden className="grid grid-cols-7 text-center">
          {WEEKDAYS.map((weekday) => (
            <span key={weekday} className="text-label-sm text-text-muted uppercase">
              {weekday}
            </span>
          ))}
        </div>
        <div className={cn('grid grid-cols-7 place-items-center gap-y-space-sm', loading && 'motion-safe:animate-pulse')}>
          {monthGrid(month).map((cell) =>
            cell.inMonth ? (
              <DayCell
                key={cell.dateKey}
                day={cell.day}
                dateKey={cell.dateKey}
                kind={dayKind(storiesByDate.get(cell.dateKey), cell.dateKey, todayKey)}
                isToday={cell.dateKey === todayKey}
                isSelected={cell.dateKey === selectedDate}
                onSelect={onSelectDate}
                onOpen={onOpenDate}
              />
            ) : (
              <span key={cell.dateKey} aria-hidden className="flex h-11 w-10 items-center justify-center text-label-md text-text-muted opacity-30">
                {cell.day}
              </span>
            ),
          )}
        </div>
      </div>

      <Legend />
    </section>
  )
}

type DayCellProps = {
  day: number
  dateKey: string
  kind: DayKind
  isToday: boolean
  isSelected: boolean
  onSelect: (dateKey: string) => void
  onOpen: (dateKey: string) => void
}

function DayCell({ day, dateKey, kind, isToday, isSelected, onSelect, onOpen }: DayCellProps) {
  const disabled = kind === 'locked' || kind === 'none'
  const label = `${formatLongDate(dateKey)}${isToday ? ', today' : ''}, ${KIND_LABEL[kind]}`

  return (
    <button
        type="button"
        aria-label={label}
        aria-pressed={isSelected}
        disabled={disabled}
        onClick={() => onSelect(dateKey)}
        onDoubleClick={() => onOpen(dateKey)}
        className={cn(
          'flex h-11 w-10 cursor-pointer flex-col items-center justify-center gap-0.5 rounded text-body-md text-text-headline transition-all outline-none hover:bg-surface-muted focus-visible:ring-3 focus-visible:ring-primary-container/30',
          kind === 'catch-up' && 'bg-container-blue-subtle text-label-md font-bold text-primary hover:bg-container-blue-soft',
          disabled && 'cursor-not-allowed text-label-md text-text-muted opacity-40',
          isToday && 'scale-105 bg-primary text-label-md font-bold text-on-primary shadow-layer-2 hover:bg-secondary',
          isSelected && !isToday && 'ring-2 ring-primary-container',
        )}
      >
        <span>{day}</span>
        <DayMarker kind={kind} isToday={isToday} />
      </button>
  )
}

function DayMarker({ kind, isToday }: { kind: DayKind; isToday: boolean }) {
  if (kind === 'none') return null
  if (kind === 'completed') {
    return <CircleCheck className={cn('size-3', isToday ? 'text-on-primary' : 'text-success-base')} aria-hidden />
  }
  const dot = isToday
    ? 'bg-on-tertiary-container motion-safe:animate-pulse'
    : kind === 'catch-up'
      ? 'bg-accent-electric'
      : kind === 'not-started'
        ? 'bg-border-strong'
        : null
  return dot ? <span className={cn('size-1.5 rounded-full', dot)} aria-hidden /> : null
}

function Legend() {
  return (
    <ul className="flex flex-wrap items-center justify-between gap-x-space-md gap-y-space-xs pt-space-xs text-label-sm text-text-muted">
      <li className="flex items-center gap-1.5">
        <CircleCheck className="size-3.5 text-success-base" aria-hidden />
        Completed
      </li>
      <li className="flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-primary" aria-hidden />
        Today
      </li>
      <li className="flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-accent-electric" aria-hidden />
        Catch Up
      </li>
      <li className="flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-border-strong" aria-hidden />
        Not Started
      </li>
    </ul>
  )
}
