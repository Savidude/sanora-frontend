import { createFileRoute } from '@tanstack/react-router'
import { CalendarPage } from '@/features/calendar/calendar-page'
import { getSignedInUser } from '@/lib/auth'

export const Route = createFileRoute('/_authenticated/')({
  loader: () => getSignedInUser(),
  component: CalendarPage,
})
