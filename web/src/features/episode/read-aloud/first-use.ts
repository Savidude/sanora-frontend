const STORAGE_PREFIX = 'sanora.read-aloud.'

/** What the learner has been shown about reading aloud, on this device. */
type Seen = 'intro' | 'tip'

export function seen(what: Seen) {
  try {
    return localStorage.getItem(STORAGE_PREFIX + what) === '1'
  } catch {
    return false
  }
}

export function markSeen(what: Seen) {
  try {
    localStorage.setItem(STORAGE_PREFIX + what, '1')
  } catch {
    // Private mode: they'll be shown it again next time.
  }
}
