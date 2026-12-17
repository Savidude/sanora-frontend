import type { TextSegment } from '../prompt-text'

/** A word: letters and digits, with `'` or `-` allowed between them. */
export const WORD = /[\p{L}\p{M}\d]+(?:['’-][\p{L}\p{M}\d]+)*/u
const WORDS = new RegExp(WORD.source, 'gu')
const SPLIT_ON_WORDS = new RegExp(`(${WORD.source})`, 'u')

export function countWords(text: string) {
  return text.match(WORDS)?.length ?? 0
}

/** The words of a scene's text, in order, as written: what the learner is to read. Glosses and translations aren't read. */
export function wordsOf(segments: TextSegment[]) {
  return segments.flatMap((segment) => (segment.kind === 'text' ? segment.text : segment.word).match(WORDS) ?? [])
}

/** Text split into its words (odd positions) and what lies between them (even positions). */
export function splitWords(text: string) {
  return text.split(SPLIT_ON_WORDS)
}
