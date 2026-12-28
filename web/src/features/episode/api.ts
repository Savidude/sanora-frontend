import { queryOptions } from '@tanstack/react-query'
import { ApiError, apiRequest } from '@/lib/api'
import type { ReadingAward, XpAward } from '@/features/xp/types'
import { saveSession } from './saved-sessions'
import type { AdvanceResult, ClarifyRequest, ClarifyResponse, DailyHistoryResponse, DailyReviewResponse, DailyTutorResponse, Episode, Feedback, NarrationResponse, StoryPrompt, TutorResponse, TutorResponseReview } from './types'

/**
 * Each tutor message is written by a model call, which can take up to a minute.
 * Wait longer than the backend does, so its own timeout is what ends a slow reply.
 */
const TUTOR_TIMEOUT_MS = 120_000

/** Quotes sometimes arrive escaped twice (`\\"Lähde nyt.\\"`), leaving a stray backslash. */
const unescapeQuotes = (text: string) => text.replace(/\\(["'])/g, '$1')

function toPrompt(response: TutorResponse, messageId?: string | null): StoryPrompt {
  // Annotations index into the message, so an annotated message is used exactly as sent
  // (the backend unescapes its quotes before annotating).
  const annotations = response.annotations ?? undefined
  return {
    finnish: annotations ? response.message : unescapeQuotes(response.message),
    annotations,
    english: response.message_en == null ? undefined : unescapeQuotes(response.message_en),
    hints: response.hints ?? [],
    messageId: messageId ?? undefined,
  }
}

function toProgress(response: TutorResponse, sessionId: string) {
  return {
    sessionId,
    currentState: response.current_story_state,
    totalTurns: response.total_story_states,
    complete: response.story_complete,
  }
}

const HEADLINES: Record<Feedback['result'], string> = {
  correct: 'Great job!',
  correction: 'Almost!',
}

/**
 * The tutor's comment opens with a short exclamation ("Good effort! Your meaning
 * is clear…"), which the card shows as its headline. Without one, the result
 * gives the headline and the whole comment is the message.
 */
export function splitFeedback(feedback: string, result: Feedback['result']) {
  const match = /^\s*([^.!?]{1,30}!)\s*([\s\S]*)$/.exec(feedback)
  if (match && match[1].trim().split(/\s+/).length <= 4) return { headline: match[1].trim(), message: match[2].trim() }
  return { headline: HEADLINES[result], message: feedback.trim() }
}

const bareWord = (word: string) => word.toLowerCase().replace(/[^\p{L}\p{M}'-]/gu, '')

/** Words of the mistake that none of the corrections use: the ones the learner got wrong. */
export function wrongWords(mistake: string, corrections: { finnish: string }[]) {
  const correct = new Set(corrections.flatMap((c) => c.finnish.split(/\s+/).map(bareWord)))
  return mistake
    .split(/\s+/)
    .map(bareWord)
    .filter((word) => word && !correct.has(word))
}

export function toFeedback(review: TutorResponseReview): Feedback {
  const details = review.error_details
  const result = details ? 'correction' : 'correct'
  return {
    result,
    ...splitFeedback(review.feedback, result),
    translation: review.translation_en ?? undefined,
    corrected: (details && review.corrected_message) || undefined,
    error: details
      ? {
          mistake: details.user_mistake,
          wrongWords: wrongWords(details.user_mistake, details.corrections),
          explanation: details.explanation,
          corrections: details.corrections,
        }
      : undefined,
  }
}

/** `POST /api/v1/daily/chat/initialize`: starts the day's story from its beginning. */
export async function initializeEpisode(date: string, signal?: AbortSignal): Promise<Episode> {
  const response = await apiRequest<DailyTutorResponse>('api/v1/daily/chat/initialize', {
    method: 'POST',
    body: { date },
    signal,
    timeoutMs: TUTOR_TIMEOUT_MS,
  })
  saveSession(date, response.session_id)
  return { ...toProgress(response, response.session_id), turns: [{ prompt: toPrompt(response, response.message_id) }] }
}

/** `GET /api/v1/daily/chat/history`: everything said so far in a session. */
export async function fetchHistory(sessionId: string, signal?: AbortSignal) {
  const history = await apiRequest<DailyHistoryResponse>(
    `api/v1/daily/chat/history?session_id=${encodeURIComponent(sessionId)}`,
    { signal },
  )
  return episodeFromHistory(history)
}

/**
 * Loads a session from its history. If the app closed between a reply's review
 * and the story going on, the history ends with the learner's message: catch the
 * story up with `advance`. If that can't be done now, the page offers to retry.
 */
export async function resumeEpisode(sessionId: string, signal?: AbortSignal): Promise<Episode> {
  const episode = await fetchHistory(sessionId, signal)
  if (!awaitingStory(episode)) return episode
  try {
    return applyAdvance(episode, (await advanceEpisode(sessionId, signal)).result)
  } catch (error) {
    if (signal?.aborted) throw error
    return episode
  }
}

/**
 * Replays a session's history: each tutor message opens a turn, and the
 * learner's message after it answers that turn, reviewed in the tutor message
 * that follows.
 */
export function episodeFromHistory({ session_id, messages, replay_until }: DailyHistoryResponse): Episode {
  let episode: Episode | undefined
  for (const entry of messages) {
    if (entry.role === 'user') {
      if (episode && !episode.complete) episode = applyReview(episode, entry.message, undefined, entry.message_id)
      continue
    }
    const result = toAdvanceResult(entry.tutor_response, session_id, entry.message_id, entry.xp_earned)
    result.next.readingXp = entry.reading_xp ?? undefined
    if (!episode) {
      const { feedback: _review, xpEarned: _xp, next, ...progress } = result
      episode = { ...progress, turns: [{ prompt: next }] }
    } else if (awaitingStory(episode)) {
      episode = applyAdvance(episode, result)
    } else {
      // Two tutor messages in a row: keep the later one as the open turn.
      const { feedback: _review, xpEarned: _xp, next, ...progress } = result
      episode = { ...episode, ...progress, turns: [...episode.turns.slice(0, -1), { prompt: next }] }
    }
  }
  if (!episode) throw new ApiError('This story has no saved progress.', null)
  return { ...episode, replayUntil: replay_until }
}

/** The XP the story has earned so far, from replies and from reading scenes aloud. */
export function storyXp(episode: Episode) {
  return episode.turns.reduce((sum, turn) => sum + (turn.response?.xpEarned ?? 0) + (turn.prompt.readingXp ?? 0), 0)
}

/** One message of a finished story, as it is listened to. */
export type StoryClip = {
  /** The message's ID, the handle for its audio. */
  id: string
  kind: 'scene' | 'reply'
  title: string
  /** How long its text is, for its share of the progress bar. */
  length: number
}

/** The story's messages in the order they are listened to. */
export function storyClips(episode: Episode): StoryClip[] {
  const clips: StoryClip[] = []
  episode.turns.forEach(({ prompt, response }, i) => {
    if (prompt.messageId) {
      clips.push({ id: prompt.messageId, kind: 'scene', title: response ? `Scene ${i + 1}` : 'The end', length: prompt.finnish.length })
    }
    if (response?.messageId) {
      const { corrected } = response.feedback ?? {}
      clips.push({ id: response.messageId, kind: 'reply', title: corrected ? 'Your reply, corrected' : 'Your reply', length: (corrected ?? response.text).length })
    }
  })
  return clips
}

export const episodeKey = (date: string, sessionId?: string) => ['episode', date, sessionId ?? 'new'] as const

/** Resumes `sessionId` from its history when given, or else starts the day's story afresh. */
export function episodeQuery(date: string, sessionId?: string) {
  return queryOptions({
    queryKey: episodeKey(date, sessionId),
    queryFn: ({ signal }) => (sessionId ? resumeEpisode(sessionId, signal) : initializeEpisode(date, signal)),
    // Initializing creates a session on the server: do it once per visit, never
    // again in the background, and keep the conversation in the cache as turns
    // are answered. Leaving the screen drops it; coming back loads it again.
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
}

/** The backend's answer when a step of the turn is out of order (see `useTurn`). */
export const isConflict = (error: unknown) => error instanceof ApiError && error.status === 409

/**
 * `POST /api/v1/daily/chat/continue`: step 1 of a turn, the review of the
 * learner's reply. Never retried: a repeat would have the reply reviewed twice.
 */
export async function reviewReply(sessionId: string, reply: string): Promise<{ feedback: Feedback; messageId: string | null }> {
  const response = await apiRequest<DailyReviewResponse>('api/v1/daily/chat/continue', {
    method: 'POST',
    body: { session_id: sessionId, message: reply },
    timeoutMs: TUTOR_TIMEOUT_MS,
  })
  return { feedback: toFeedback(response.response_review), messageId: response.message_id ?? null }
}

/** The longest question `clarify` accepts. */
export const MAX_QUESTION_LENGTH = 2000

/** The question as it is sent, or `undefined` if it's empty or too long for `clarify`. */
export function validQuestion(question: string) {
  const trimmed = question.trim()
  return trimmed && trimmed.length <= MAX_QUESTION_LENGTH ? trimmed : undefined
}

/**
 * `POST /api/v1/daily/chat/clarify`: an answer to a question about the review of
 * one of the learner's messages. Each call stands alone (the backend remembers no
 * earlier question) and the model can take 10–40 seconds, so wait as long as for
 * the story itself.
 */
export async function clarifyReview(sessionId: string, messageId: string, question: string): Promise<string> {
  const body: ClarifyRequest = { session_id: sessionId, message_id: messageId, question }
  const response = await apiRequest<ClarifyResponse>('api/v1/daily/chat/clarify', { method: 'POST', body, timeoutMs: TUTOR_TIMEOUT_MS })
  return response.answer
}

function toAdvanceResult(response: TutorResponse, sessionId: string, messageId?: string | null, xpEarned?: number | null): AdvanceResult {
  return {
    ...toProgress(response, sessionId),
    feedback: response.response_review ? toFeedback(response.response_review) : undefined,
    xpEarned: xpEarned ?? undefined,
    next: toPrompt(response, messageId),
  }
}

/**
 * `POST /api/v1/daily/chat/advance`: step 2 of a turn, the story's next message
 * (or its ending) and what the reply earned. It repeats the review from step 1
 * in `response_review`.
 */
export async function advanceEpisode(sessionId: string, signal?: AbortSignal): Promise<{ result: AdvanceResult; award?: XpAward }> {
  const response = await apiRequest<DailyTutorResponse>('api/v1/daily/chat/advance', {
    method: 'POST',
    body: { session_id: sessionId },
    signal,
    timeoutMs: TUTOR_TIMEOUT_MS,
  })
  return {
    result: { ...toAdvanceResult(response, response.session_id, response.message_id, response.xp?.earned), replayUntil: response.replay_until },
    award: response.xp ?? undefined,
  }
}

/** The learner has answered the open turn and the story hasn't gone on yet. */
export function awaitingStory(episode: Episode) {
  return !episode.complete && episode.turns.at(-1)?.response != null
}

/** The episode with `reply` answering the open turn, and its review once known. */
export function applyReview(episode: Episode, reply: string, feedback?: Feedback, messageId?: string | null): Episode {
  const turns = episode.turns.slice()
  const open = turns.length - 1
  turns[open] = { ...turns[open], response: { text: reply, feedback, messageId } }
  return { ...episode, turns }
}

/**
 * The episode once the story goes on after the answered turn. The review it
 * repeats is only used if the turn has none yet (its review response was lost).
 */
export function applyAdvance(episode: Episode, { feedback, xpEarned, next, ...progress }: AdvanceResult): Episode {
  const turns = episode.turns.slice()
  const last = turns.length - 1
  const response = turns[last].response
  if (response) turns[last] = { ...turns[last], response: { ...response, feedback: response.feedback ?? feedback, xpEarned } }
  if (next.finnish.trim()) turns.push({ prompt: next })
  return { ...episode, ...progress, turns }
}

/**
 * `GET /api/v1/daily/chat/audio`: the narration of one message. The backend
 * makes a scene's audio when the scene is written, so it is usually `ready`, but a
 * reply's only when it is first asked for. While it is `pending`, ask again shortly.
 */
export function fetchNarration(sessionId: string, messageId: string, signal?: AbortSignal) {
  const query = new URLSearchParams({ session_id: sessionId, message_id: messageId })
  return apiRequest<NarrationResponse>(`api/v1/daily/chat/audio?${query}`, { signal })
}

/**
 * `POST /api/v1/daily/chat/read-aloud`: awards XP for a scene read aloud to its
 * end. Tried once more if it fails, unless the backend refused it: it never pays
 * twice for the same reading.
 */
export async function recordReading(sessionId: string, messageId: string, wordsRead: number): Promise<ReadingAward> {
  const send = () =>
    apiRequest<ReadingAward>('api/v1/daily/chat/read-aloud', {
      method: 'POST',
      body: { session_id: sessionId, message_id: messageId, words_read: wordsRead },
    })
  try {
    return await send()
  } catch (error) {
    if (error instanceof ApiError && error.status != null && error.status < 500) throw error
    return send()
  }
}

/** The XP that reading a scene aloud has earned, as far as the app knows. */
export const readingXpOf = (episode: Episode | undefined, messageId: string) =>
  episode?.turns.find(({ prompt }) => prompt.messageId === messageId)?.prompt.readingXp ?? 0

/** The episode once reading a scene aloud has earned `readingXp` in all. */
export function applyReading(episode: Episode, messageId: string, readingXp: number): Episode {
  return {
    ...episode,
    turns: episode.turns.map((turn) => (turn.prompt.messageId === messageId ? { ...turn, prompt: { ...turn.prompt, readingXp } } : turn)),
  }
}
