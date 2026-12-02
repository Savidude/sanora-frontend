import { CircleAlert, CircleCheck, Info, type LucideIcon } from 'lucide-react'
import type { Feedback } from './types'

export type Tone = {
  status: string
  statusClass: string
  badge: string
  card: string
  header: string
  text: string
  icon: LucideIcon
}

export const TONES: Record<Feedback['result'], Tone> = {
  correct: {
    status: 'Accepted',
    statusClass: 'text-success-base',
    badge: '100% correct',
    card: 'border-success-base/25 bg-success-container',
    header: '',
    text: 'text-success-base',
    icon: CircleCheck,
  },
  minor: {
    status: 'Small fix',
    statusClass: 'text-pending-text',
    badge: 'Minor',
    card: 'border-pending-border bg-surface-pure',
    header: 'border-b border-pending-border/60 bg-pending-container',
    text: 'text-pending-text',
    icon: Info,
  },
  incorrect: {
    status: 'Needs correction',
    statusClass: 'text-error-base',
    badge: 'Correction',
    card: 'border-error-base/25 bg-surface-pure',
    header: 'border-b border-error-base/10 bg-error-container/50',
    text: 'text-error-base',
    icon: CircleAlert,
  },
}
