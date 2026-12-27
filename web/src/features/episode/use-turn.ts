import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { advanceEpisode, applyAdvance, applyReview, awaitingStory, episodeKey, isConflict, resumeEpisode, reviewReply } from './api'
import type { XpAward } from '@/features/xp/types'
import type { Episode } from './types'

/**
 * Where the turn in progress is: the reply being reviewed (`/continue`), or the
 * story being written (`/advance`).
 */
export type TurnStep = { step: 'idle' } | { step: 'reviewing'; reply: string } | { step: 'advancing' }

const message = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong.')

/**
 * Runs the learner's turns: `/continue` reviews the reply, then `/advance`
 * writes the story's next message. One turn at a time, and `/continue` is never
 * sent twice for the same reply, since that would have it reviewed twice.
 *
 * - `/continue` answers 409: an earlier reply is still waiting for the story.
 *   The story catches up from the history, and this reply goes back in the box.
 * - `/continue` fails otherwise: its response may just have been lost, so ask
 *   `/advance`. It goes on only if the reply was reviewed; if it can't, the reply
 *   goes back in the box.
 * - `/advance` fails: try once more, then offer a retry. A 409 means the story
 *   already went on (or nothing was reviewed), so reload the history.
 */
export function useTurn({
  date,
  session,
  episode,
  onReplyReturned,
  onAward,
}: {
  date: string
  /** The session in the URL, which keys the cached episode. */
  session: string | undefined
  episode: Episode | undefined
  /** A reply that wasn't processed, to put back in the box. */
  onReplyReturned: (reply: string) => void
  /** What a reply earned, once the story has gone on after it. */
  onAward: (award: XpAward) => void
}) {
  const queryClient = useQueryClient()
  const [turn, setTurn] = useState<TurnStep>({ step: 'idle' })
  const [sendError, setSendError] = useState<string>()
  const [advanceError, setAdvanceError] = useState<string>()
  const inFlight = useRef(false)

  const update = (change: (episode: Episode) => Episode) =>
    queryClient.setQueryData<Episode>(episodeKey(date, session), (current) => current && change(current))

  /** Rebuilds the conversation from the history, catching the story up if it can. */
  async function reload(sessionId: string) {
    try {
      const fresh = await resumeEpisode(sessionId)
      update(() => fresh)
      if (awaitingStory(fresh)) setAdvanceError("The story didn't continue.")
    } catch (error) {
      setAdvanceError(message(error))
    }
  }

  async function advance(sessionId: string) {
    setTurn({ step: 'advancing' })
    setAdvanceError(undefined)
    for (let attempt = 1; ; attempt++) {
      try {
        const { result, award } = await advanceEpisode(sessionId)
        update((current) => applyAdvance(current, result))
        if (award) onAward(award)
        return
      } catch (error) {
        if (isConflict(error)) return reload(sessionId)
        if (attempt === 2) return setAdvanceError(message(error))
      }
    }
  }

  function returnReply(reply: string, error: string) {
    onReplyReturned(reply)
    setSendError(error)
  }

  async function run(work: () => Promise<void>) {
    if (inFlight.current) return
    inFlight.current = true
    try {
      await work()
    } finally {
      inFlight.current = false
      setTurn({ step: 'idle' })
    }
  }

  const send = (reply: string) =>
    run(async () => {
      if (!episode || awaitingStory(episode) || episode.complete) return
      const { sessionId } = episode
      setSendError(undefined)
      setTurn({ step: 'reviewing', reply })

      try {
        const { feedback, messageId } = await reviewReply(sessionId, reply)
        update((current) => applyReview(current, reply, feedback, messageId))
      } catch (error) {
        if (isConflict(error)) {
          await reload(sessionId)
          return returnReply(reply, "Your previous reply was still being answered, so this one wasn't sent. It's back in the box to send again.")
        }
        // The review may have worked and only its response got lost: if so, the story can go on.
        try {
          const { result, award } = await advanceEpisode(sessionId)
          update((current) => applyAdvance(applyReview(current, reply), result))
          if (award) onAward(award)
        } catch {
          returnReply(reply, `Couldn't get the tutor's answer. ${message(error)} Your reply is back in the box to send again.`)
        }
        return
      }

      await advance(sessionId)
    })

  const retryAdvance = () => run(async () => (episode ? advance(episode.sessionId) : undefined))

  const waiting = episode != null && awaitingStory(episode)
  return {
    turn,
    /** Sending is blocked: a turn is in progress, or the story hasn't gone on after the last reply. */
    busy: turn.step !== 'idle' || waiting,
    sendError,
    /** Set when the story couldn't go on after the last reply; `retryAdvance` tries again. */
    advanceError: turn.step === 'idle' && waiting ? (advanceError ?? "The story didn't continue.") : undefined,
    send,
    retryAdvance,
  }
}
