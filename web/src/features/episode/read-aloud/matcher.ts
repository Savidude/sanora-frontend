/**
 * Deciding which words of a scene the learner has read, from what the speech
 * recogniser heard. The scene's words are known, so this isn't dictation: it
 * keeps a pointer at the next word to read and only moves it when that word
 * (or, rarely, one just after it) is heard. Half-said attempts at the word
 * (`kau… kaup… kauppa`) never move it; they are collected as fragments. A
 * learner who reads on past a word that wasn't recognised isn't held up by it:
 * once the words after it are clearly heard, it's left behind as missed.
 */

/** Tries at a word after which the learner is offered to skip it. */
export const STUCK_AFTER = 3

/** Lower case, with everything but letters and digits removed, so `Kahvila,` and `kahvila` compare equal. */
export function normalizeWord(raw: string) {
  return raw.normalize('NFC').toLocaleLowerCase('fi').replace(/[^\p{L}\p{M}\d]/gu, '')
}

/** The words of a transcript, normalised. */
export function tokenize(transcript: string) {
  return transcript.split(/\s+/).map(normalizeWord).filter(Boolean)
}

/** Letters a recogniser (or an accent) easily swaps for each other: swapping them costs half. */
const SIMILAR = new Set(['aä', 'oö', 'uy', 'eä', 'dt', 'kg', 'pb', 'vw', 'sz', 'ij'].flatMap(([x, y]) => [x + y, y + x]))

/**
 * How far apart two words are, in letters changed, added or removed. Changes a
 * recogniser often makes to a correctly said word cost half: a long sound heard
 * short or a short one long (`tulee`/`tule`, `kahvila`/`kahvilla`), and similar
 * sounds (`ä`/`a`, `d`/`t`). Not `lenient`, every change costs one.
 */
export function editDistance(a: string, b: string, { lenient = true } = {}) {
  const half = lenient ? 0.5 : 1
  const insertCost = (j: number) => (j >= 2 && b[j - 1] === b[j - 2] ? half : 1)
  let previous = [0]
  for (let j = 1; j <= b.length; j++) previous[j] = previous[j - 1] + insertCost(j)
  for (let i = 1; i <= a.length; i++) {
    const removed = i >= 2 && a[i - 1] === a[i - 2] ? half : 1
    const row = [previous[0] + removed]
    for (let j = 1; j <= b.length; j++) {
      const swap = a[i - 1] === b[j - 1] ? 0 : SIMILAR.has(a[i - 1] + b[j - 1]) ? half : 1
      row[j] = Math.min(previous[j] + removed, row[j - 1] + insertCost(j), previous[j - 1] + swap)
    }
    previous = row
  }
  return previous[b.length]
}

export type MatchKind = 'exact' | 'close'

/**
 * Finnish clitics: endings added to a whole word (`yritätkö`, `onhan`,
 * `minäkin`). Recognisers often leave them off, or write them apart (which
 * `advance` puts back together), so the word without one is close to the word.
 */
const CLITICS = ['kaan', 'kään', 'han', 'hän', 'kin', 'ko', 'kö', 'pa', 'pä']

/** How a whole Finnish word can end: in a vowel or one of these consonants. */
const WORD_END = /[aeiouyäöntslr]$/

/**
 * Whether `heard` is `expected` without its clitic. What's left must be a word
 * itself: a half-said word (`kaup` for `kauppa`, which only looks like
 * `kaup` + `pa`) doesn't end the way a Finnish word does, and a short one
 * (`on` for `onko`, `lei` for `leipä`) is likely another word, or a fragment.
 */
function withoutClitic(expected: string, heard: string) {
  return heard.length >= 4 && WORD_END.test(heard) && CLITICS.some((clitic) => expected === heard + clitic)
}

/** How much `heard` may differ from an `expected` word of this length (see `editDistance`). */
function allowance(length: number) {
  if (length <= 3) return 0.5
  if (length === 4) return 1
  if (length <= 7) return 1.5
  if (length <= 10) return 2
  return 3
}

/**
 * Whether `heard` is the `expected` word. Both are normalised. The learner is
 * reading the word from the screen, so a recogniser that hears something close
 * to it most likely misheard it: a word may differ a little (`close`), more
 * for a long word, and less for a short one. It must start the same way, though,
 * and a fragment of the word (`kaup` for `kauppa`, as the recogniser hears a
 * word while it's still being said) is not the word.
 */
export function matchKind(expected: string, heard: string): MatchKind | null {
  if (expected === heard) return 'exact'
  if (withoutClitic(expected, heard)) return 'close'
  if (!heard || (heard[0] !== expected[0] && !SIMILAR.has(expected[0] + heard[0]))) return null
  // A start of the word is a fragment, unless it lacks only its last letter and could be a whole word (`tule` for `tulee`).
  if (expected.startsWith(heard) && (expected.length - heard.length > 1 || !WORD_END.test(heard))) return null
  return editDistance(expected, heard) <= allowance(expected.length) ? 'close' : null
}

/** Whether `heard`, which isn't the word, sounds like a try at it: a start of it, or similar. */
export function isAttempt(expected: string, heard: string) {
  if (heard.length < 2 || heard[0] !== expected[0]) return false
  if (expected.startsWith(heard)) return true
  return 1 - editDistance(expected, heard, { lenient: false }) / Math.max(expected.length, heard.length) >= 0.4
}

/** Words this short are often not picked up by the recogniser, so a learner isn't held back by them. */
const SHORT_WORD = 3
/** How many words ahead of the pointer a heard word may be, when the words between are short. */
const MAX_JUMP = 2

/** How far ahead `heard` is, if it is the word after only short words; otherwise 0. */
function jumpTo(expected: string[], pointer: number, heard: string) {
  for (let jump = 1; jump <= MAX_JUMP; jump++) {
    const target = expected[pointer + jump]
    if (target === undefined) return 0
    if (expected[pointer + jump - 1].length > SHORT_WORD) return 0
    if (target.length > SHORT_WORD && target === heard) return jump
  }
  return 0
}

/** How many words a learner may leave behind, when what they say next is clearly further on. */
const MAX_LEFT_BEHIND = 3

/**
 * Whether `heard` from index `h` is clearly some words after the pointer: the
 * learner carried on reading past a word that wasn't recognised. That takes two
 * words in a row (`tulee pöytäsi`), not a long one, or the scene's last word,
 * because a single word could just be the same word further on. Returns how
 * far ahead the first one is, or 0.
 */
function catchUp(expected: string[], pointer: number, heard: string[], h: number) {
  for (let ahead = 1; ahead <= MAX_LEFT_BEHIND; ahead++) {
    const first = expected[pointer + ahead]
    if (first === undefined) return 0
    if (!matchKind(first, heard[h])) continue
    const second = expected[pointer + ahead + 1]
    if (second === undefined ? first.length > SHORT_WORD : heard[h + 1] !== undefined && matchKind(second, heard[h + 1]) && (first.length > SHORT_WORD || second.length > SHORT_WORD)) {
      return ahead
    }
  }
  return 0
}

export type Advance = {
  /** The new pointer: the index of the next word to read. */
  pointer: number
  /** The words read, in order. `assumed` ones were short words skipped over, taken as read. */
  committed: { index: number; assumed: boolean }[]
  /** Words the learner read past without them being heard, because they carried on. */
  missed: number[]
  /** Heard words that were tries at a word, with the index of that word. */
  attempts: { index: number; text: string }[]
  /** A close match waiting to be heard again before it counts. */
  pendingClose?: string
  /** How many of the heard words were used up by the words read: those after are still to be matched. */
  consumed: number
}

/**
 * Moves the pointer through the words just heard. A close (not exact) match
 * counts once the recogniser is sure of it: it's `final`, it has been heard
 * again (`pendingClose` from the previous call, or earlier in these words), or
 * the recogniser has moved on to another word after it. Until then it may be a
 * word still being said.
 */
export function advance(expected: string[], pointer: number, heard: string[], options: { final: boolean; pendingClose?: string }): Advance {
  const result: Advance = { pointer, committed: [], missed: [], attempts: [], consumed: 0 }
  for (let h = 0; h < heard.length; h++) {
    if (result.pointer >= expected.length) break
    const target = expected[result.pointer]
    // Recognisers often split a long Finnish word in two (`pöytä si`, `aamu pala`): heard together, it's the word.
    const next = heard[h + 1]
    if (next !== undefined && target.length > SHORT_WORD && heard[h] + next === target) {
      result.committed.push({ index: result.pointer, assumed: false })
      result.pointer += 1
      h += 1
      result.consumed = h + 1
      continue
    }
    const word = heard[h]
    const kind = matchKind(target, word)
    const sure = options.final || options.pendingClose === word || result.pendingClose === word || h < heard.length - 1
    if (kind === 'exact' || (kind === 'close' && sure)) {
      result.committed.push({ index: result.pointer, assumed: false })
      result.pointer += 1
      result.pendingClose = undefined
      result.consumed = h + 1
      continue
    }
    if (kind === 'close') {
      result.pendingClose = word
      continue
    }
    const jump = jumpTo(expected, result.pointer, word)
    if (jump > 0) {
      for (let i = 0; i < jump; i++) result.committed.push({ index: result.pointer + i, assumed: true })
      result.committed.push({ index: result.pointer + jump, assumed: false })
      result.pointer += jump + 1
      result.consumed = h + 1
      continue
    }
    const ahead = catchUp(expected, result.pointer, heard, h)
    if (ahead > 0) {
      // Short words in between were most likely said and dropped by the recogniser; longer ones were missed.
      for (let i = result.pointer; i < result.pointer + ahead; i++) {
        if (expected[i].length > SHORT_WORD) result.missed.push(i)
        else result.committed.push({ index: i, assumed: true })
      }
      result.committed.push({ index: result.pointer + ahead, assumed: false })
      result.pointer += ahead + 1
      result.pendingClose = undefined
      result.consumed = h + 1
      continue
    }
    if (isAttempt(target, word)) result.attempts.push({ index: result.pointer, text: word })
  }
  return result
}
