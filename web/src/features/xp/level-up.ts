import { useEffect, useState } from 'react'
import type { XpAward } from './types'

/**
 * The last level the learner was congratulated on, kept in this browser. A level
 * above it is a level-up they haven't been told about yet, even if they left the
 * story or reloaded the page after reaching it.
 */
const KEY = 'sanora.celebrated-level'

function read(): number | undefined {
  try {
    return Number(localStorage.getItem(KEY)) || undefined
  } catch {
    return undefined
  }
}

function save(level: number) {
  try {
    localStorage.setItem(KEY, String(level))
  } catch {
    // Storage full or blocked: level-ups go uncelebrated rather than being repeated.
  }
}

/** On sign-out, so the next learner on this browser starts from their own level. */
export function forgetCelebratedLevel() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nothing was stored.
  }
}

/** If this browser has no level on record yet, notes the one held before `award`, so a level-up it brings still counts. */
export function noteLevelBefore({ level, leveled_up }: XpAward) {
  if (read() == null) save(leveled_up ? level.number - 1 : level.number)
}

/**
 * Whether the learner's current level still has to be celebrated, and how to mark
 * it as done. The first level this browser sees is taken as it is: it was reached
 * before, or elsewhere.
 */
export function useLevelUp(level: number | undefined) {
  const [celebrated, setCelebrated] = useState(read)

  function celebrate(reached: number) {
    save(reached)
    setCelebrated(reached)
  }

  useEffect(() => {
    // Lower than the one on record: another learner's, or the levels were changed.
    if (level != null && (celebrated == null || level < celebrated)) save(level)
  }, [level, celebrated])

  return { leveledUp: level != null && celebrated != null && level > celebrated, celebrate }
}
