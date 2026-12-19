import type { TutorAnnotation } from './types'

/**
 * A run of plain text, or a Finnish word or phrase with help attached:
 * `gloss` is shown under it straight away (the tutor bracketed it as hard),
 * `translation` only when the learner taps it.
 */
export type TextSegment =
  | { kind: 'text'; text: string }
  | { kind: 'term'; word: string; translation?: string; gloss?: string }

export type ParsedPrompt = {
  /** The scene, without its closing question. */
  narrative: TextSegment[]
  /** The final sentence, which asks the learner what they do. Null if the prompt is a single sentence. */
  question: TextSegment[] | null
}

const WORD = /[\p{L}\p{M}\d'’-]+/u
// The run of words, separated only by spaces, that ends right before a gloss.
const TRAILING_WORDS = new RegExp(`(?:${WORD.source}\\s+)*${WORD.source}\\s*$`, 'u')
const GLOSS = /\(([^()]+)\)/g

// English words that Finnish expresses with an ending rather than a word of its own.
const ENGLISH_FUNCTION_WORDS = new Set([
  'a', 'an', 'the', 'of', 'on', 'in', 'at', 'to', 'into', 'onto', 'from', 'by', 'with', 'for',
  'do', 'does', 'did', 'you', 'i', 'he', 'she', 'it', 'we', 'they', 'is', 'are', 'was', 'be',
])
const MAX_PHRASE_WORDS = 3
/** Finnish words this long are usually compounds standing for two English nouns (lasisaarella, "glass island"). */
const COMPOUND_LENGTH = 10

function contentWordCount(english: string) {
  return english
    .toLowerCase()
    .split(/[^\p{L}'’]+/u)
    .map((word) => word.replace(/['’]s$/, ''))
    .filter((word) => word && !ENGLISH_FUNCTION_WORDS.has(word)).length
}

/**
 * How many of the words before a gloss it covers. The tutor brackets the
 * English after a word or a short phrase (`tumman varjon (dark shadow)`), so
 * this matches the gloss's content words against the Finnish words before it,
 * only reaching back over words that look like a modifier in agreement or a
 * genitive (ending in -n, or ending the same way as the word glossed).
 */
function phraseLength(words: string[], gloss: string) {
  const head = words[words.length - 1]
  let wanted = contentWordCount(gloss) - (head.length >= COMPOUND_LENGTH ? 2 : 1)
  let length = 1
  while (wanted > 0 && length < Math.min(words.length, MAX_PHRASE_WORDS)) {
    const word = words[words.length - 1 - length].toLowerCase()
    const agrees = word.endsWith('n') || word.slice(-2) === head.toLowerCase().slice(-2)
    if (!agrees) break
    length += 1
    wanted -= word.length >= COMPOUND_LENGTH ? 2 : 1
  }
  return length
}

function segmentList() {
  const segments: TextSegment[] = []
  const pushText = (value: string) => {
    if (!value) return
    const previous = segments[segments.length - 1]
    if (previous?.kind === 'text') previous.text += value
    else segments.push({ kind: 'text', text: value })
  }
  return { segments, pushText }
}

// `sana[[word]]`, optionally followed by a gloss to show: `sana[[word]](word)`.
const TRANSLATED = /\[\[([^\]]*)\]\](?:\s*\(([^()]+)\))?/g

/**
 * The tutor's current format: every word or phrase is followed by its English
 * in `[[ ]]`, and hard ones also by a gloss in brackets. Whatever lies between
 * one marker and the next is the word or phrase, after any leading spaces and
 * punctuation (`kupin[[cup]]—mutta[[but]]`).
 */
function parseTranslated(text: string): TextSegment[] {
  const { segments, pushText } = segmentList()
  let last = 0
  for (const match of text.matchAll(TRANSLATED)) {
    const before = text.slice(last, match.index)
    const run = TRAILING_WORDS.exec(before)
    const translation = match[1].trim() || undefined
    const gloss = match[2]?.trim() || undefined
    if (!run) {
      pushText(before + (gloss ? ` (${gloss})` : ''))
    } else {
      pushText(before.slice(0, run.index))
      segments.push({ kind: 'term', word: run[0].trim(), translation, gloss })
      pushText(run[0].slice(run[0].trimEnd().length))
    }
    last = match.index + match[0].length
  }
  pushText(text.slice(last))
  return segments
}

/**
 * The tutor's current format: plain Finnish, with the English for each word or phrase sent
 * alongside by offset. A `gloss` annotation is shown on tap (a term's `translation`); a `help`
 * one, for hard words, is shown beneath the word (a term's `gloss`).
 */
function parseAnnotated(text: string, annotations: TutorAnnotation[]): TextSegment[] {
  const { segments, pushText } = segmentList()
  let last = 0
  for (const { start, end, english, kind } of annotations) {
    // The backend sends them ordered and inside the text; skip any that aren't rather than garble the scene.
    if (start < last || end <= start || end > text.length) continue
    pushText(text.slice(last, start))
    const word = text.slice(start, end)
    segments.push(kind === 'help' ? { kind: 'term', word, gloss: english } : { kind: 'term', word, translation: english })
    last = end
  }
  pushText(text.slice(last))
  return segments
}

/**
 * Splits Finnish text into plain runs and words or phrases with a gloss or translation.
 * With `annotations` the text is plain; without, the English is inline and parsed out.
 */
export function parseGlosses(text: string, annotations?: TutorAnnotation[]): TextSegment[] {
  if (annotations) return parseAnnotated(text, annotations)
  return text.includes('[[') ? parseTranslated(text) : parseBracketGlosses(text)
}

/**
 * The older format, with only bracketed glosses: how many words a gloss covers
 * has to be guessed (see `phraseLength`).
 */
function parseBracketGlosses(text: string): TextSegment[] {
  const { segments, pushText } = segmentList()

  let last = 0
  for (const match of text.matchAll(GLOSS)) {
    const before = text.slice(last, match.index)
    const run = TRAILING_WORDS.exec(before)
    if (!run) {
      // Brackets with no word before them: leave them as written.
      pushText(before + match[0])
    } else {
      const words = run[0].trim().split(/\s+/)
      const covered = words.slice(-phraseLength(words, match[1])).join(' ')
      const phraseStart = before.trimEnd().length - covered.length
      pushText(before.slice(0, phraseStart))
      segments.push({ kind: 'term', word: covered, gloss: match[1].trim() })
    }
    last = match.index + match[0].length
  }
  pushText(text.slice(last))
  return segments
}

// Everything up to the last sentence end (`.`, `!`, `?` or `…`, perhaps with a
// closing quote), then the final sentence. Translations and glosses may contain
// punctuation, so they are skipped over as a whole.
const FINAL_SENTENCE = /^([\s\S]*[.!?…][”"»]?)\s+((?:\[\[[^\]]*\]\]|\([^()]*\)|[^.!?…()[\]])+[.!?…]?[”"»]?)\s*$/

// The same split for plain text, which has no markers to skip over.
const PLAIN_FINAL_SENTENCE = /^([\s\S]*[.!?…][”"»]?)(\s+)([^.!?…]+[.!?…]?[”"»]?)\s*$/

/** Separates the prompt's final sentence, the question the learner answers, from the scene before it. */
export function parsePrompt(finnish: string, annotations?: TutorAnnotation[]): ParsedPrompt {
  if (annotations) return parseAnnotatedPrompt(finnish, annotations)
  const text = finnish.trim()
  const match = FINAL_SENTENCE.exec(text)
  if (!match) return { narrative: parseGlosses(text), question: null }
  return { narrative: parseGlosses(match[1]), question: parseGlosses(match[2]) }
}

/** `parsePrompt` for plain text, giving each part the annotations that fall in it. The text isn't trimmed, so offsets still fit. */
function parseAnnotatedPrompt(text: string, annotations: TutorAnnotation[]): ParsedPrompt {
  const match = PLAIN_FINAL_SENTENCE.exec(text)
  if (!match) return { narrative: parseAnnotated(text, annotations), question: null }

  const [, scene, gap, question] = match
  const questionStart = scene.length + gap.length
  return {
    narrative: parseAnnotated(scene, annotations.filter((a) => a.end <= scene.length)),
    question: parseAnnotated(
      question,
      annotations
        .filter((a) => a.start >= questionStart)
        .map((a) => ({ ...a, start: a.start - questionStart, end: a.end - questionStart })),
    ),
  }
}
