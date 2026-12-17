/**
 * The browser's speech recognition (the Web Speech API). TypeScript's DOM types
 * don't include it, and Safari and older Chrome only have it as
 * `webkitSpeechRecognition`, so the little of it this feature uses is described here.
 */

export type RecognitionResult = {
  readonly isFinal: boolean
  readonly length: number
  readonly [alternative: number]: { readonly transcript: string; readonly confidence: number }
}

export type RecognitionEvent = {
  /** The first result that changed; the ones before it are as they were. */
  readonly resultIndex: number
  readonly results: { readonly length: number; readonly [index: number]: RecognitionResult }
}

export interface Recognition {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onresult: ((event: RecognitionEvent) => void) | null
  onerror: ((event: { readonly error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}

export type RecognitionConstructor = new () => Recognition

/** The browser's speech recogniser, or undefined where there is none (e.g. Firefox). */
export function recognitionConstructor(): RecognitionConstructor | undefined {
  if (typeof window === 'undefined') return undefined
  const speech = window as unknown as { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor }
  return speech.SpeechRecognition ?? speech.webkitSpeechRecognition
}

/** Finnish, which both Chrome's and Safari's recognisers support. */
export const RECOGNITION_LANGUAGE = 'fi-FI'
