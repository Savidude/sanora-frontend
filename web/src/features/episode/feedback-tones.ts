import { CircleCheck, Info, type LucideIcon } from 'lucide-react'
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
  correction: {
    status: 'Has a correction',
    statusClass: 'text-pending-text',
    badge: 'Correction',
    card: 'border-pending-border bg-surface-pure',
    header: 'border-b border-pending-border/60 bg-pending-container',
    text: 'text-pending-text',
    icon: Info,
  },
}
