import { useRef, useState } from 'react'
import { ApiError } from '@/lib/api'
import { clarifyReview, isConflict, validQuestion } from './api'

/** One question about a review, and the tutor's answer. */
export type Exchange = { question: string; answer: string }

/** Everything asked about one message's review. */
export type Clarification = {
  /** The answered questions, oldest first. Each was a request of its own: the tutor doesn't remember the earlier ones. */
  thread: Exchange[]
  /** The question being answered. */
  pending?: string
  /** What's in the question box. */
  draft: string
  error?: string
  /** The backend has no stored review for this message (409), so it can't be explained. */
  unavailable?: boolean
}

const NONE: Clarification = { thread: [], draft: '' }

function errorMessage(error: unknown) {
  if (isConflict(error)) return "This feedback can't be explained."
  if (error instanceof ApiError && (error.status === 502 || error.status === 503)) return "The tutor couldn't answer just now. Please try again."
  return error instanceof Error ? error.message : 'Something went wrong.'
}

/**
 * The questions learners ask about their reviews, keyed by the message's ID and
 * kept in memory only (the history doesn't return them). Asking never touches the
 * story's turn, so it works while the next scene loads and after it has arrived.
 * One question per message can be in flight; different messages can be asked about in parallel.
 */
export function useClarifications(sessionId: string | undefined) {
  const [byMessage, setByMessage] = useState<Record<string, Clarification>>({})
  const inFlight = useRef(new Set<string>())

  const change = (messageId: string, update: (current: Clarification) => Partial<Clarification>) =>
    setByMessage((all) => {
      const current = all[messageId] ?? NONE
      return { ...all, [messageId]: { ...current, ...update(current) } }
    })

  async function ask(messageId: string, text: string) {
    const question = validQuestion(text)
    if (!sessionId || !question || inFlight.current.has(messageId)) return
    inFlight.current.add(messageId)
    change(messageId, () => ({ pending: question, draft: '', error: undefined }))
    try {
      const answer = await clarifyReview(sessionId, messageId, question)
      change(messageId, (current) => ({ pending: undefined, thread: [...current.thread, { question, answer }] }))
    } catch (error) {
      const unavailable = isConflict(error)
      // The question goes back in the box (unless the learner has started another) so it can be sent again.
      change(messageId, (current) => ({
        pending: undefined,
        error: errorMessage(error),
        unavailable: unavailable || current.unavailable,
        draft: unavailable ? current.draft : current.draft || question,
      }))
    } finally {
      inFlight.current.delete(messageId)
    }
  }

  return {
    of: (messageId: string) => byMessage[messageId] ?? NONE,
    setDraft: (messageId: string, draft: string) => change(messageId, () => ({ draft })),
    ask,
  }
}
