import { useCallback, useEffect, useRef, useState } from 'react'
import { advance, normalizeWord, STUCK_AFTER, tokenize, type Advance } from './matcher'
import { RECOGNITION_LANGUAGE, recognitionConstructor, type Recognition, type RecognitionEvent, type RecognitionResult } from './speech'

export type ReadAloudPhase = 'idle' | 'listening' | 'done' | 'blocked'
/** Why listening couldn't go on. */
export type ReadAloudError = 'denied' | 'no-microphone' | 'network' | 'language'

/** How a scene's reading stands. */
export type ReadAloudView = {
  phase: ReadAloudPhase
  /** The scene's words as written, in reading order. */
  words: string[]
  /** How many words are read: the index of the word to read next. */
  read: number
  /** What was heard of the word being read, one entry per try. */
  attempts: string[]
  /**
   * The last few words of what was heard most recently, so the learner can see
   * the microphone is working even when what it heard wasn't a try at the word.
   */
  heard: string[]
  /** Whether what was heard most recently was a try at the word being read. */
  heardTry: boolean
  /**
   * The learner has tried the word being read a few times, so is offered to
   * skip it. Once offered, the offer stays until the word is read or skipped,
   * even if the recogniser later revises what it heard into fewer tries.
   */
  stuck: boolean
  /** Words the learner skipped. */
  skipped: number[]
  error?: ReadAloudError
  /** Something to tell the learner while idle, e.g. that nothing was heard. */
  notice?: string
}

const IDLE: ReadAloudView = { phase: 'idle', words: [], read: 0, attempts: [], heard: [], heardTry: false, stuck: false, skipped: [] }
/** How many of the words heard last are shown. */
const HEARD_SHOWN = 4

/** How long the "Nicely read!" message stays. */
export const TOAST_MS = 4000
/** The browser ends a recognition after a while; it is restarted this many times in a row without hearing anything. */
const MAX_SILENT_RESTARTS = 3
const RESTART_DELAY_MS = 200
/**
 * A recogniser that has neither heard anything nor ended for this long has
 * stalled (browsers end one after a few seconds of silence), so it is replaced.
 */
export const STALL_MS = 15_000
/**
 * A recogniser that has heard words but then hears nothing new for this long
 * is stopped and started again. Chrome can go on listening, sending what it
 * heard before again and again, but not hear the word the learner keeps
 * repeating; a new run of it does. Stopping also makes it settle what it heard.
 */
export const NUDGE_MS = 1500
/** How long a stopped recogniser has to end before it's replaced. */
const END_WAIT_MS = 1500

/**
 * Where the reading stood when the recogniser began a phrase (one of its
 * results). The recogniser sends a phrase again each time it revises it, with
 * everything heard so far, so each version is worked out afresh from here,
 * rather than added on top of the last version.
 */
type PhraseBase = {
  pointer: number
  attempts: string[]
  skipped: number[]
  pendingClose?: string
  /** Words at the phrase's start to leave out: those heard before this point. */
  from: number
}

type PhraseStart = PhraseBase & {
  /** The phrase's index in the recogniser's results. */
  index: number
  /** How many words the latest version of the phrase has. */
  heard: number
  /**
   * Where the reading stood when the pointer last moved in this phrase. Each
   * version is also worked out from here, because the recogniser can revise
   * words earlier in a long phrase so that, worked out from the start, the
   * phrase falls behind; the learner saying the word being read must still
   * read it, not wait for the phrase to end.
   */
  tail?: PhraseBase
}

type Session = {
  key: string
  recognition: Recognition
  /** The words, normalised. */
  expected: string[]
  pointer: number
  attempts: string[]
  stuck: boolean
  skipped: number[]
  /** A close match heard in an earlier phrase, which counts if the next phrase has it again. */
  pendingClose?: string
  /** The phrase being heard. */
  phrase?: PhraseStart
  /**
   * The final phrases counted in this run of the recogniser, by index, so one
   * sent again isn't counted twice. Kept with their words, because Chrome on
   * Android can number every phrase 0: a different phrase at a counted index is a new one.
   */
  finals: Map<number, string>
  silentRestarts: number
  /** Ending on purpose: the recogniser's `end` event isn't a reason to restart. */
  ending: boolean
  restart?: ReturnType<typeof setTimeout>
  /** Fires if the recogniser goes quiet for too long, which means it has stalled. */
  watchdog?: ReturnType<typeof setTimeout>
  /** Fires if, having heard words, the recogniser hears nothing new for a while (see `NUDGE_MS`). */
  nudge?: ReturnType<typeof setTimeout>
  /** What the recogniser sent last, to tell something new from the same again. */
  lastSent?: string
}

/**
 * How many guesses at each phrase to ask the recogniser for. Its first guess at
 * a learner's Finnish is sometimes English (`coffee la` for `kahvila`), and a
 * later guess is often the Finnish one; the scene's words decide between them.
 */
const ALTERNATIVES = 5

/**
 * Of the recogniser's guesses at a phrase, the one that reads furthest into the
 * scene, then the one that leaves fewest words behind, then one that is at least
 * a try at the word being read; on a tie, the recogniser's own order (its most
 * confident first).
 */
function bestGuess<T extends { outcome: Advance }>(result: RecognitionResult, run: (words: string[]) => T) {
  const score = ({ pointer, missed, attempts }: Advance) => [pointer, -missed.length, attempts.some((a) => a.index === pointer) ? 1 : 0]
  let best: (T & { heard: string[]; score: number[] }) | undefined
  for (let k = 0; k < Math.max(result.length, 1); k++) {
    const heard = tokenize(result[k]?.transcript ?? '')
    const ran = run(heard)
    const guess = { ...ran, heard, score: score(ran.outcome) }
    if (!best || isBetter(guess.score, best.score)) best = guess
  }
  return best!
}

/** Whether score `a` beats `b`, comparing in order. */
function isBetter(a: number[], b: number[]) {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i]
  return false
}

/** Lets a recogniser go: no more events from it, and it stops listening. */
function release(recognition: Recognition) {
  recognition.onresult = null
  recognition.onerror = null
  recognition.onend = null
  try {
    recognition.abort()
  } catch {
    // Already stopped.
  }
}

/** With `sanora.read-aloud.debug` set in local storage, what the recogniser sends is logged, to see why a word isn't read. */
function debug(...what: unknown[]) {
  try {
    if (!localStorage.getItem('sanora.read-aloud.debug')) return
  } catch {
    return
  }
  const [kind, event] = what
  if (kind === 'result' && event && typeof event === 'object' && 'results' in event) {
    const { resultIndex, results } = event as RecognitionEvent
    const phrases = Array.from({ length: results.length }, (_, i) => {
      const result = results[i]
      return `${i}${result.isFinal ? ' final' : ''}: ${Array.from({ length: result.length }, (_, k) => result[k].transcript).join(' | ')}`
    })
    console.debug('[read-aloud] result from', resultIndex, phrases)
  } else console.debug('[read-aloud]', ...what)
}

const ERRORS: Record<string, ReadAloudError> = {
  'not-allowed': 'denied',
  'service-not-allowed': 'denied',
  'audio-capture': 'no-microphone',
  network: 'network',
  'language-not-supported': 'language',
}

/**
 * Reading a scene aloud: the learner reads, the browser's speech recogniser
 * listens, and the words read are tracked (see `matcher.ts`). One scene is read
 * at a time. The view is kept after the reading ends, so the words stay
 * highlighted, until the next turn arrives. `onFinish` is told when a scene has
 * been read to its end, and how many of its words were read rather than skipped.
 */
export function useReadAloud(turnCount: number, onFinish?: (key: string, wordsRead: number) => void) {
  const supported = recognitionConstructor() !== undefined
  const [state, setState] = useState<{ key: string; view: ReadAloudView }>()
  const stateRef = useRef(state)
  const session = useRef<Session | null>(null)
  // The recogniser's events outlive the render they were set up in.
  const onFinishRef = useRef(onFinish)
  useEffect(() => {
    onFinishRef.current = onFinish
  })

  const publish = useCallback((next: typeof state) => {
    stateRef.current = next
    setState(next)
  }, [])
  const update = useCallback(
    (changes: Partial<ReadAloudView>) => {
      const current = stateRef.current
      if (current) publish({ key: current.key, view: { ...current.view, ...changes } })
    },
    [publish],
  )

  /** Ends the recogniser, without touching what's shown. */
  const teardown = useCallback(() => {
    const current = session.current
    session.current = null
    if (!current) return
    current.ending = true
    clearTimeout(current.restart)
    clearTimeout(current.watchdog)
    clearTimeout(current.nudge)
    release(current.recognition)
  }, [])

  const finish = useCallback(
    (current: Session) => {
      teardown()
      update({ phase: 'done', read: current.expected.length, attempts: [], stuck: false, skipped: current.skipped, notice: undefined })
      onFinishRef.current?.(current.key, current.expected.length - new Set(current.skipped).size)
    },
    [teardown, update],
  )

  const fail = useCallback(
    (error: ReadAloudError) => {
      teardown()
      update({ phase: 'blocked', error, attempts: [], stuck: false })
    },
    [teardown, update],
  )

  function handleResult(current: Session, event: RecognitionEvent) {
    debug('result', event)
    // The same as before, sent again, isn't hearing anything.
    const sent = Array.from({ length: event.results.length }, (_, i) => `${event.results[i].isFinal ? 'final' : ''}:${event.results[i][0]?.transcript ?? ''}`).join('|')
    if (sent === current.lastSent) return
    current.lastSent = sent
    current.silentRestarts = 0
    watch(current)
    nudgeLater(current)
    for (let i = event.resultIndex; i < event.results.length && session.current === current; i++) {
      const result = event.results[i]
      const transcript = result[0]?.transcript ?? ''
      // A phrase already counted as final, sent again. (Not one heard since, which on Android can be the same words at the same index.)
      if (result.isFinal && current.phrase?.index !== i && current.finals.get(i) === transcript) continue
      if (current.phrase?.index !== i) {
        current.phrase = {
          index: i,
          pointer: current.pointer,
          attempts: current.attempts,
          skipped: current.skipped,
          pendingClose: current.pendingClose,
          from: 0,
          heard: 0,
        }
      }
      const phrase = current.phrase
      // This version of the phrase, from where the reading stood when it began or when the pointer last moved
      // (whichever reads further), as the recogniser's best fitting guess.
      const { heard, outcome, base } = bestGuess(result, (words) => {
        let best: { outcome: Advance; base: PhraseBase } | undefined
        for (const base of phrase.tail ? [phrase, phrase.tail] : [phrase]) {
          const outcome = advance(current.expected, base.pointer, words.slice(base.from), { final: result.isFinal, pendingClose: base.pendingClose })
          if (!best || outcome.pointer > best.outcome.pointer) best = { outcome, base }
        }
        return best!
      })
      phrase.heard = heard.length
      const tries = (index: number) => outcome.attempts.filter((a) => a.index === index).map((a) => a.text)
      const attempts = outcome.pointer > base.pointer ? tries(outcome.pointer) : [...base.attempts, ...tries(base.pointer)]

      // The recogniser can take back a word it had heard; what was read stays read.
      if (outcome.pointer >= current.pointer) {
        // Words read past without being heard count as skipped.
        const skipped = [...base.skipped, ...outcome.missed]
        if (outcome.pointer > current.pointer) {
          current.stuck = false
          phrase.tail = { pointer: outcome.pointer, attempts: [], skipped, from: base.from + outcome.consumed }
        }
        current.pointer = outcome.pointer
        current.attempts = attempts
        current.skipped = skipped
        current.pendingClose = outcome.pendingClose
      }
      if (current.attempts.length >= STUCK_AFTER) current.stuck = true
      if (result.isFinal) {
        current.finals.set(i, transcript)
        current.phrase = undefined
      }

      if (current.pointer >= current.expected.length) {
        finish(current)
        return
      }
      const heardTry = tries(current.pointer).length > 0
      update({ read: current.pointer, attempts: current.attempts, heard: heard.slice(-HEARD_SHOWN), heardTry, stuck: current.stuck, skipped: current.skipped })
    }
  }

  function giveUp() {
    teardown()
    update({ phase: 'idle', attempts: [], heard: [], heardTry: false, stuck: false, notice: "Couldn't hear anything. Tap the microphone to try again." })
  }

  function handleEnd(current: Session) {
    debug('end')
    if (session.current !== current || current.ending) return
    // The browser stops listening after a while, or after silence. Carry on, unless nothing has been heard for a few tries.
    clearTimeout(current.watchdog)
    clearTimeout(current.nudge)
    current.silentRestarts += 1
    if (current.silentRestarts > MAX_SILENT_RESTARTS) {
      giveUp()
      return
    }
    current.restart = setTimeout(() => {
      if (session.current === current) listenAgain(current, false)
    }, RESTART_DELAY_MS)
  }

  /**
   * Starts the session's recogniser again: the same one, which iOS needs (a new
   * one may only start in a tap), or a new one if that won't start or has stalled.
   */
  function listenAgain(current: Session, replace: boolean) {
    // A new run of the recogniser numbers its phrases from 0 again.
    current.phrase = undefined
    current.finals = new Map()
    current.lastSent = undefined
    clearTimeout(current.nudge)
    if (!replace) {
      try {
        current.recognition.start()
        watch(current)
        return
      } catch {
        // It won't start again (on Android it can be left in a bad state): use a new one.
      }
    }
    const Ctor = recognitionConstructor()
    release(current.recognition)
    if (!Ctor) return giveUp()
    attach(current, new Ctor())
    try {
      current.recognition.start()
      watch(current)
    } catch {
      giveUp()
    }
  }

  /** Waits for the recogniser to hear something or end; if it does neither, it has stalled and is replaced. */
  function watch(current: Session) {
    clearTimeout(current.watchdog)
    current.watchdog = setTimeout(() => {
      if (session.current !== current) return
      current.silentRestarts += 1
      if (current.silentRestarts > MAX_SILENT_RESTARTS) giveUp()
      else listenAgain(current, true)
    }, STALL_MS)
  }

  /**
   * Once words are heard, waits for something new; if nothing comes, the
   * recogniser is stopped, which ends it (and `handleEnd` starts it again), or
   * replaced if it won't end.
   */
  function nudgeLater(current: Session) {
    clearTimeout(current.nudge)
    current.nudge = setTimeout(() => {
      if (session.current !== current) return
      debug('nudge')
      const stuck = current.recognition
      try {
        stuck.stop()
      } catch {
        // Already stopped.
      }
      current.nudge = setTimeout(() => {
        if (session.current === current && current.recognition === stuck) listenAgain(current, true)
      }, END_WAIT_MS)
    }, NUDGE_MS)
  }

  /** Sets a recogniser up for the session and makes it the session's. */
  function attach(current: Session, recognition: Recognition) {
    recognition.lang = RECOGNITION_LANGUAGE
    recognition.continuous = true
    recognition.interimResults = true
    recognition.maxAlternatives = ALTERNATIVES
    recognition.onresult = (event) => handleResult(current, event)
    recognition.onerror = (event) => {
      debug('error', event.error)
      if (session.current !== current) return
      const error = ERRORS[event.error]
      if (error) fail(error)
    }
    recognition.onend = () => handleEnd(current)
    current.recognition = recognition
  }

  function start(key: string, words: string[]) {
    const Ctor = recognitionConstructor()
    if (!Ctor) return
    teardown()

    // After stopping part way, carry on from where the learner was.
    const previous = stateRef.current
    const resume = previous?.key === key && previous.view.phase === 'idle' && previous.view.read < words.length
    const pointer = resume ? previous.view.read : 0
    const skipped = resume ? previous.view.skipped : []

    const current: Session = {
      key,
      recognition: new Ctor(),
      expected: words.map(normalizeWord),
      pointer,
      attempts: [],
      stuck: false,
      skipped,
      finals: new Map(),
      silentRestarts: 0,
      ending: false,
    }
    attach(current, current.recognition)
    session.current = current

    publish({ key, view: { phase: 'listening', words, read: pointer, attempts: [], heard: [], heardTry: false, stuck: false, skipped } })
    // Started within the tap, which iOS requires.
    try {
      current.recognition.start()
      watch(current)
    } catch {
      fail('denied')
    }
  }

  /** Stops listening, keeping what has been read. */
  const stop = useCallback(() => {
    if (!session.current) return
    teardown()
    update({ phase: 'idle', attempts: [], heard: [], heardTry: false, stuck: false, notice: undefined })
  }, [teardown, update])

  /** Starts reading a scene, or stops if it is being read. Must be called from the tap itself. */
  function toggle(key: string, words: string[]) {
    const current = stateRef.current
    if (current?.key === key && current.view.phase === 'listening') stop()
    else start(key, words)
  }

  /** Tries again after listening couldn't start. */
  function retry() {
    const current = stateRef.current
    if (current) start(current.key, current.view.words)
  }

  /** Gives up on the word being read and moves to the next. */
  function skip() {
    const current = session.current
    if (!current) return
    current.skipped = [...current.skipped, current.pointer]
    current.pointer += 1
    current.attempts = []
    current.stuck = false
    current.pendingClose = undefined
    // The phrase being heard carries on from the next word, without what was heard of the skipped one.
    const phrase = current.phrase
    if (phrase) current.phrase = { ...phrase, pointer: current.pointer, attempts: [], skipped: current.skipped, pendingClose: undefined, from: phrase.heard, tail: undefined }
    if (current.pointer >= current.expected.length) finish(current)
    else update({ read: current.pointer, attempts: [], heard: [], heardTry: false, stuck: false, skipped: current.skipped })
  }

  // The message that the reading went well goes by itself.
  const phase = state?.view.phase
  useEffect(() => {
    if (phase !== 'done') return
    const timer = setTimeout(() => update({ phase: 'idle' }), TOAST_MS)
    return () => clearTimeout(timer)
  }, [phase, update])

  // A new turn moves the story on: stop reading and forget the scene.
  const [seenTurnCount, setSeenTurnCount] = useState(turnCount)
  if (turnCount !== seenTurnCount) {
    setSeenTurnCount(turnCount)
    setState(undefined)
  }
  useEffect(() => {
    stateRef.current = state
  }, [state])
  useEffect(() => {
    teardown()
  }, [turnCount, teardown])

  useEffect(() => teardown, [teardown])

  return {
    /** Whether this browser can recognise speech at all. Without it there's nothing to offer. */
    supported,
    /** One scene's reading, by the key it was started with. */
    of: (key: string): ReadAloudView => (state?.key === key ? state.view : IDLE),
    /** Whether the message that a scene was read is on screen right now, for callers that waited for something. */
    isShowingDone: (key: string) => stateRef.current?.key === key && stateRef.current.view.phase === 'done',
    /** The scene that is being read, or has just been, and the message or controls to show for it. */
    active: state && state.view.phase !== 'idle' ? state.view : undefined,
    toggle,
    retry,
    skip,
    stop,
  }
}
