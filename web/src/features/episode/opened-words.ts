/**
 * The words the learner has tapped open, kept in this browser so they are still
 * open when they come back to a story. Messages are identified by their ID,
 * and words by their place in the message.
 */
const KEY = 'sanora.opened-words'

function read(): Record<string, string[]> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return value && typeof value === 'object' ? (value as Record<string, string[]>) : {}
  } catch {
    return {}
  }
}

export function isWordOpened(messageId: string, place: string): boolean {
  return read()[messageId]?.includes(place) ?? false
}

export function setWordOpened(messageId: string, place: string, opened: boolean) {
  const all = read()
  const others = (all[messageId] ?? []).filter((other) => other !== place)
  const places = opened ? [...others, place] : others
  if (places.length) all[messageId] = places
  else delete all[messageId]
  try {
    localStorage.setItem(KEY, JSON.stringify(all))
  } catch {
    // Storage full or blocked: the word only stays open until the learner leaves the story.
  }
}

/** On sign-out, so the next learner on this browser doesn't get these. */
export function forgetOpenedWords() {
  localStorage.removeItem(KEY)
}
