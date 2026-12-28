import type { XpAward } from '@/features/xp/types'

/**
 * Shapes for the story play-through. The `Tutor*` / `Daily*` types mirror the
 * messaging API (see `samples/openapi.json`); the rest are what the screen
 * renders, mapped from those in `api.ts`.
 */

export type TutorHint = { finnish: string; english: string }
export type TutorCorrection = { finnish: string; english: string }

export type TutorResponseReview = {
  translation_en?: string | null
  feedback: string
  /** What was wrong and how to fix it. `null` when the reply is correct. */
  error_details?: {
    user_mistake: string
    corrections: TutorCorrection[]
    explanation: string
  } | null
  /** The whole reply in correct Finnish. Missing or null on reviews from before it existed. */
  corrected_message?: string | null
}

/**
 * English help for one word or phrase of a tutor message: `message.slice(start, end)`.
 * `gloss` is its meaning in context, shown when tapped; `help`, given only for hard words, is shown beneath it.
 */
/**
 * The English for `message.slice(start, end)`, a Finnish word or phrase: shown when the word is tapped
 * (`gloss`), or under it straight away (`help`, for words that are hard for a beginner).
 */
export type TutorAnnotation = { start: number; end: number; english: string; kind: 'gloss' | 'help' }

/** Response of `POST /api/v1/daily/chat/initialize` and `.../advance`. */
export type DailyTutorResponse = {
  /**
   * The tutor's prompt in plain Finnish. Its last sentence is the question. Messages from before
   * `annotations` existed have English glosses inline instead (`sana[[word]](help)`).
   */
  message: string
  message_en: string | null
  hints: TutorHint[]
  /** Help for words of `message`, in order. `null` or missing on messages with inline glosses. */
  annotations?: TutorAnnotation[] | null
  current_story_state: number
  total_story_states: number
  story_complete: boolean
  response_review?: TutorResponseReview | null
  session_id: string
  /** The stored tutor message, the handle for its narration (`audio`). `null` or missing if the backend couldn't store it. */
  message_id?: string | null
  /** What the reply this responds to earned. `null` or missing on `initialize`, or if awarding it failed. */
  xp?: XpAward | null
  /** On the story's last message: until when it can be listened to, or `null` if it can't be. */
  replay_until?: string | null
}

/** Response of `POST /api/v1/daily/chat/continue`: only the review of the learner's reply. */
export type DailyReviewResponse = {
  session_id: string
  response_review: TutorResponseReview
  /** The learner's stored message, the handle for `clarify`. `null` if the backend couldn't store it. */
  message_id?: string | null
}

/** Body of `POST /api/v1/daily/chat/clarify`: a question about the review of one message. */
export type ClarifyRequest = {
  session_id: string
  message_id: string
  /** 1–2000 characters. */
  question: string
}

export type ClarifyResponse = {
  session_id: string
  /** Plain text in English with Finnish examples, possibly with line breaks and light markdown. */
  answer: string
}

/**
 * Response of `GET /api/v1/daily/chat/audio?session_id=…&message_id=…`: the narration of one
 * message (a learner's is read corrected). It is made in the background, a scene's when it is
 * written and a reply's when it is first asked for, so it can still be `pending` (ask again shortly). `unavailable` means it couldn't be made.
 */
export type NarrationResponse = {
  session_id: string
  message_id: string
  status: 'ready' | 'pending' | 'unavailable'
  /** A temporary link to the MP3, when `ready`. */
  audio_url?: string | null
  /** When `audio_url` stops working. */
  expires_at?: string | null
}

/** A tutor response as stored in the session's history (no `session_id`, `message_id`, `xp` or `replay_until` of its own). */
export type TutorResponse = Omit<DailyTutorResponse, 'session_id' | 'message_id' | 'xp' | 'replay_until'>

/** One entry of a session's history: something the learner sent, or the tutor's answer. */
export type HistoryMessage =
  // `message_id` is missing or null on sessions from before clarifying existed.
  | { role: 'user'; created_at: string; message_id?: string | null; message: string }
  // `message_id` is missing or null on sessions from before narration existed.
  // `xp_earned` is what the learner's message before it earned; missing or null from before XP existed.
  // `reading_xp` is what reading this message aloud has earned; missing or null if nothing.
  | { role: 'tutor'; created_at: string; message_id?: string | null; tutor_response: TutorResponse; xp_earned?: number | null; reading_xp?: number | null }

/** Response of `GET /api/v1/daily/chat/history?session_id=…`: the session's messages, oldest first. */
export type DailyHistoryResponse = {
  session_id: string
  messages: HistoryMessage[]
  /** Until when the finished story can be listened to, or `null` if it can't be. */
  replay_until?: string | null
}

/** A word or phrase the learner can use in their reply. */
export type Hint = {
  finnish: string
  english: string
}

/** One step of the story: a scene in Finnish that ends by asking the learner to act. */
export type StoryPrompt = {
  /**
   * The scene in Finnish. With `annotations` it is plain text; without, it is in an older
   * format with the English inline, e.g. `kuiskauksen[[a whisper]]` or `kuiskauksen (a whisper)`.
   */
  finnish: string
  /** Help for words of `finnish`, by offset. Missing on scenes with inline English. */
  annotations?: TutorAnnotation[]
  /** A fluent English translation of the whole prompt. */
  english?: string
  hints: Hint[]
  /** Handle for the scene's narration. Missing if the backend didn't give one, so it can't be listened to. */
  messageId?: string
  /** The XP that reading the scene aloud has earned. Missing if none. */
  readingXp?: number
}

export type Correction = {
  finnish: string
  english?: string
}

/** Whether the learner's reply was correct, or has something to correct. */
export type FeedbackResult = 'correct' | 'correction'

export type Feedback = {
  result: FeedbackResult
  /** Short opener, e.g. "Great job!" or "Good effort!". */
  headline: string
  /** The rest of the tutor's comment. May be empty when the comment was only the headline. */
  message: string
  /** The learner's reply in English, when the tutor gives one. */
  translation?: string
  /** The whole reply in correct Finnish, when it had a mistake. Missing on older reviews. */
  corrected?: string
  error?: {
    /** The part of the reply that was wrong, as the learner wrote it. */
    mistake: string
    /** Words in `mistake` that the corrections change; they are struck through. */
    wrongWords: string[]
    /** In English. `backticks` mark Finnish words, `**bold**` the correct form. */
    explanation: string
    corrections: Correction[]
  }
}

export type Turn = {
  prompt: StoryPrompt
  /** Missing until the learner has answered this prompt. */
  response?: {
    text: string
    /** Handle for asking about this reply's review. Missing if the backend didn't give one, so it can't be clarified. */
    messageId?: string | null
    /** Missing if the tutor didn't review this reply. */
    feedback?: Feedback
    /** The XP it earned. Missing until the story has gone on, or if it isn't known. */
    xpEarned?: number
  }
}

export type Episode = {
  /** Sent with every `continue` request. */
  sessionId: string
  /** The story state the open turn is at, counting from 1. */
  currentState: number
  totalTurns: number
  /** Answered turns, then the open one. Once the story is complete, the last one is its ending. */
  turns: Turn[]
  complete: boolean
  /** Until when the finished story can be listened to; `null` if it can't be. Missing if the backend doesn't say. */
  replayUntil?: string | null
}

/** The story going on after an answered turn (`advance`, or the next tutor message in history). */
export type AdvanceResult = Omit<Episode, 'turns'> & {
  /** The answered turn's review, repeated. Only used if the turn has none yet. */
  feedback?: Feedback
  /** The XP the answered turn earned, if known. */
  xpEarned?: number
  /** The tutor's next message: the next prompt, or the ending once the story is complete. */
  next: StoryPrompt
}
