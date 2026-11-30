/**
 * The session the learner last started for each day's story, kept in this
 * browser so "Continue" can resume it from its history. The calendar API
 * doesn't say which session belongs to a story in progress yet; once it does,
 * its `session_id` takes precedence over this.
 */
const KEY = 'sanora.episode-sessions'

function read(): Record<string, string> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return value && typeof value === 'object' ? (value as Record<string, string>) : {}
  } catch {
    return {}
  }
}

export function savedSession(date: string): string | undefined {
  return read()[date]
}

export function saveSession(date: string, sessionId: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), [date]: sessionId }))
  } catch {
    // Storage full or blocked: "Continue" will start the story again instead.
  }
}

/** On sign-out, so the next learner on this browser doesn't get these. */
export function forgetSavedSessions() {
  localStorage.removeItem(KEY)
}
