import { ChevronDown, CircleAlert, CircleHelp, Languages, Lightbulb, LoaderCircle, Mic, MicOff, Pause, Volume2 } from 'lucide-react'
import { Fragment, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { isWordOpened, setWordOpened } from './opened-words'
import { parseGlosses, parsePrompt, type TextSegment } from './prompt-text'
import type { ReadAloudView } from './read-aloud/use-read-aloud'
import { countWords, splitWords, wordsOf } from './read-aloud/words'
import type { StoryPrompt } from './types'
import type { Narration, NarrationSpeed } from './use-narration'

/** The scene's listen button: its state, and what tapping it does. */
export type NarrationControl = Narration & {
  onToggle: () => void
  onSpeedChange: (speed: NarrationSpeed) => void
}

/** The scene's read-aloud button: how the reading stands, and what tapping it does. */
export type ReadAloudControl = {
  view: ReadAloudView
  /** Start reading the scene (or stop, if it is being read), given the words to be read. */
  onToggle: (words: string[]) => void
  /** Present until the learner has been shown what the button is for. */
  tip?: { onDismiss: () => void }
}

type PromptCardProps = {
  prompt: StoryPrompt
  number: number
  /** The turn waiting for the learner's reply. */
  active: boolean
  /** The story's closing message: no question to answer and no hints. */
  ending?: boolean
  /** Listening to the scene. Missing when it has no narration (older sessions). */
  narration?: NarrationControl
  /** Reading the scene aloud. Missing where the browser can't recognise speech. */
  readAloud?: ReadAloudControl
  /** Being played as part of the whole story. */
  playing?: boolean
}

/** The tutor's side of a turn: the scene in Finnish with glosses, its question, the translation and hints. */
export function PromptCard({ prompt, number, active, ending = false, narration, readAloud, playing = false }: PromptCardProps) {
  const { narrative, question } = useMemo(
    () =>
      ending
        ? { narrative: parseGlosses(prompt.finnish, prompt.annotations), question: null }
        : parsePrompt(prompt.finnish, prompt.annotations),
    [prompt.finnish, prompt.annotations, ending],
  )
  const [showTranslation, setShowTranslation] = useState(false)
  const translationId = useId()

  // What the learner reads aloud: the whole scene, question included.
  const narrativeWords = useMemo(() => wordsOf(narrative), [narrative])
  const words = useMemo(() => [...narrativeWords, ...(question ? wordsOf(question) : [])], [narrativeWords, question])
  const reading = readAloud && readingOf(readAloud.view)
  const isReading = readAloud?.view.phase === 'listening'

  return (
    <div className="mr-auto flex w-full max-w-[92%] flex-col gap-space-sm">
      <article
        aria-label={ending ? 'Story ending' : `Scene ${number}`}
        className={cn(
          'flex flex-col rounded-lg rounded-tl-sm border border-border-subtle bg-surface-pure p-space-md shadow-layer-1',
          active && 'ring-1 ring-primary/20',
          playing && 'ring-2 ring-primary-container',
        )}
      >
        <header className="mb-2.5 flex items-center justify-between gap-space-sm border-b border-surface-muted pb-2">
          <h3 className="flex min-w-0 items-center gap-1.5 text-label-sm tracking-wider text-text-headline uppercase">
            <span className={cn('size-2 shrink-0 rounded-full bg-primary', (active || isReading) && 'motion-safe:animate-pulse')} aria-hidden />
            <span className={cn('truncate', (isReading || playing) && 'text-primary')}>{isReading ? 'Reading aloud' : ending ? 'Story ending' : 'Scene narrative'}</span>
            {playing && <Volume2 className="size-4 shrink-0 text-primary" aria-hidden />}
          </h3>
          <div className="flex shrink-0 items-center gap-1.5">
          {narration && narration.phase !== 'idle' && <SpeedToggle speed={narration.speed} onChange={narration.onSpeedChange} />}
          {narration && <ListenButton narration={narration} ending={ending} disabled={isReading} />}
          {readAloud && <ReadAloudButton control={readAloud} onToggle={() => readAloud.onToggle(words)} />}
          {prompt.english && (
          <button
            type="button"
            aria-pressed={showTranslation}
            aria-controls={translationId}
            aria-label="English translation"
            onClick={() => setShowTranslation((shown) => !shown)}
            className={cn(
              'inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-label-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-primary-container/30 active:scale-95',
              showTranslation
                ? 'border-primary bg-primary text-on-primary'
                : 'border-border-subtle bg-surface-subtle text-text-body hover:border-container-blue-soft hover:bg-container-blue-subtle hover:text-primary',
            )}
          >
            <Languages className={cn('size-3.5', !showTranslation && 'text-primary')} aria-hidden />
            EN
          </button>
          )}
          </div>
        </header>

        {narration?.error && (
          <p role="status" className="-mt-1 mb-2 flex items-center gap-1.5 text-label-sm font-normal text-text-muted">
            <CircleAlert className="size-3.5 shrink-0 text-error-base" aria-hidden />
            {narration.error}
          </p>
        )}

        {readAloud?.view.notice && (
          <p role="status" className="-mt-1 mb-2 flex items-center gap-1.5 text-label-sm font-normal text-text-muted">
            <CircleAlert className="size-3.5 shrink-0 text-error-base" aria-hidden />
            {readAloud.view.notice}
          </p>
        )}

        <p lang="fi" className="text-body-lg leading-[2.4] text-text-headline">
          <Segments segments={narrative} messageId={prompt.messageId} part="scene" reading={reading} />
        </p>

        {question && (
          <div className="mt-2 flex items-center justify-between gap-space-sm rounded-md border border-container-blue-soft bg-container-blue-subtle p-3">
            <p lang="fi" className="flex flex-wrap items-baseline gap-x-1.5 text-body-lg leading-[2] font-bold text-text-headline">
              <span className="rounded-sm bg-primary px-1.5 py-0.5 text-label-sm tracking-wider text-on-primary uppercase" lang="fi">
                Kysymys
              </span>
              <span>
                <Segments segments={question} messageId={prompt.messageId} part="question" reading={reading} start={narrativeWords.length} />
              </span>
            </p>
            <CircleHelp className="size-4.5 shrink-0 text-primary" aria-hidden />
          </div>
        )}

        {prompt.english && (
        <div
          id={translationId}
          hidden={!showTranslation}
          className="mt-3 flex flex-col gap-1.5 rounded-md border border-container-blue-soft bg-container-blue-subtle/70 p-3.5"
        >
          <p className="flex items-center gap-1.5 text-label-sm tracking-wider text-primary uppercase">
            <Languages className="size-3.5" aria-hidden />
            English translation
          </p>
          <p lang="en" className="text-body-md text-text-body italic">
            {prompt.english}
          </p>
        </div>
        )}
      </article>

      {!ending && prompt.hints.length > 0 && <Hints hints={prompt.hints} />}
    </div>
  )
}

/** DESIGN.md's "Audio Replay Trigger": a round micro-button with a cobalt icon. */
function ListenButton({ narration, ending, disabled }: { narration: NarrationControl; ending: boolean; disabled?: boolean }) {
  const { phase } = narration
  const label =
    phase === 'loading' ? 'Loading narration' : phase === 'playing' ? 'Pause narration' : ending ? 'Listen to the ending' : 'Listen to scene'
  const Icon = phase === 'loading' ? LoaderCircle : phase === 'playing' ? Pause : Volume2

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-busy={phase === 'loading'}
      disabled={disabled}
      onClick={narration.onToggle}
      className={cn(
        'flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-all outline-none hover:scale-105 focus-visible:ring-3 focus-visible:ring-primary-container/30 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100',
        phase === 'playing'
          ? 'border-tertiary bg-tertiary-container text-on-tertiary'
          : phase === 'paused'
            ? 'border-primary bg-primary text-on-primary'
            : 'border-container-blue-soft bg-container-blue-subtle text-primary hover:border-primary',
      )}
    >
      <Icon className={cn('size-4', phase === 'loading' && 'animate-spin')} aria-hidden />
    </button>
  )
}

const READ_BUTTON: Record<ReadAloudView['phase'], string> = {
  idle: 'border-container-blue-soft bg-container-blue-subtle text-primary hover:border-primary',
  listening: 'border-primary-container bg-primary-container text-on-primary',
  blocked: 'border-error-base/30 bg-error-container text-error-base',
  done: 'border-success-base/30 bg-success-container text-success-base',
}

/** Starts or stops reading the scene aloud: the microphone beside the listen button. */
function ReadAloudButton({ control, onToggle }: { control: ReadAloudControl; onToggle: () => void }) {
  const { phase } = control.view
  const label = phase === 'listening' ? 'Stop reading aloud' : 'Read the scene aloud'
  const Icon = phase === 'blocked' ? MicOff : Mic

  return (
    <span className="relative flex">
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-pressed={phase === 'listening'}
        onClick={onToggle}
        className={cn(
          'flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-all outline-none hover:scale-105 focus-visible:ring-3 focus-visible:ring-primary-container/30 active:scale-95',
          READ_BUTTON[phase],
        )}
      >
        <Icon className="size-4" aria-hidden />
      </button>
      {control.tip && (
        <div role="note" className="absolute top-[calc(100%+0.625rem)] right-0 z-10 w-60 rounded-md border border-container-blue-soft bg-surface-pure p-3.5 pb-1.5 shadow-layer-2">
          <span aria-hidden className="absolute -top-[7px] right-2.5 size-3 rotate-45 border-t border-l border-container-blue-soft bg-surface-pure" />
          <p className="text-body-md font-bold text-text-headline">Try reading it aloud</p>
          <p className="mt-1 text-bilingual-subtext font-normal text-text-muted">Say the scene out loud. Each word lights up as you read it.</p>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={control.tip.onDismiss}
              className="h-11 cursor-pointer rounded px-2 text-label-md text-primary-container outline-none hover:bg-container-blue-subtle focus-visible:ring-3 focus-visible:ring-primary-container/30"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </span>
  )
}

/** Switches the narration between normal speed and slower, for following along. */
function SpeedToggle({ speed, onChange }: { speed: NarrationSpeed; onChange: (speed: NarrationSpeed) => void }) {
  const slow = speed === 0.75
  return (
    <button
      type="button"
      aria-pressed={slow}
      aria-label="Slower narration"
      onClick={() => onChange(slow ? 1 : 0.75)}
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center rounded-full border px-2.5 py-1 text-label-sm tabular-nums transition-colors outline-none focus-visible:ring-3 focus-visible:ring-primary-container/30 active:scale-95',
        slow
          ? 'border-primary bg-primary text-on-primary'
          : 'border-border-subtle bg-surface-subtle text-text-body hover:border-container-blue-soft hover:bg-container-blue-subtle hover:text-primary',
      )}
    >
      {slow ? '0.75×' : '1×'}
    </button>
  )
}

/** How a word of the scene stands while it is read aloud. */
type WordState = 'todo' | 'read' | 'current' | 'stuck' | 'skipped'

/** Present while a scene's words are being tracked: the state of each, by its place in the scene. */
type Reading = { stateOf: (index: number) => WordState }

function readingOf(view: ReadAloudView): Reading | undefined {
  if (view.phase === 'idle' && view.read === 0 && view.skipped.length === 0) return undefined
  const skipped = new Set(view.skipped)
  return {
    stateOf: (index) => {
      if (skipped.has(index)) return 'skipped'
      if (index < view.read) return 'read'
      if (view.phase === 'listening' && index === view.read) return view.stuck ? 'stuck' : 'current'
      return 'todo'
    },
  }
}

const WORD_STATES: Record<WordState, string> = {
  todo: '',
  read: 'bg-container-blue-soft text-on-primary-fixed-variant',
  current: 'bg-surface-pure ring-2 ring-primary-container ring-inset',
  stuck: 'bg-pending-container text-pending-text ring-2 ring-pending-base ring-inset',
  skipped: 'bg-surface-muted text-text-muted',
}

/** One word of the scene, lit up as the learner gets to it. Its padding is cancelled out, so the text doesn't move. */
function ReadWord({ state, children }: { state: WordState; children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null)
  // Keep the word being read in view, clear of the bar at the bottom.
  useEffect(() => {
    if (state === 'current' || state === 'stuck') ref.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
  }, [state])

  return (
    <span
      ref={ref}
      data-read-state={state}
      className={cn('-mx-0.5 scroll-mt-24 scroll-mb-64 rounded-sm px-0.5 transition-colors duration-150', WORD_STATES[state])}
    >
      {children}
    </span>
  )
}

/** Text with each of its words marked for reading; `start` is the place in the scene of its first word. */
function Words({ text, start, reading }: { text: string; start: number; reading: Reading }) {
  let index = start
  return splitWords(text).map((part, i) => (i % 2 === 0 ? part : <ReadWord key={i} state={reading.stateOf(index++)}>{part}</ReadWord>))
}

/** `start` is the place in the scene of the first word of `segments`, when the words are being read. */
function Segments({
  segments,
  messageId,
  part,
  reading,
  start = 0,
}: {
  segments: TextSegment[]
  /** Whose words these are, for remembering the ones opened. Missing if the message wasn't stored. */
  messageId?: string
  part: 'scene' | 'question'
  reading?: Reading
  start?: number
}) {
  let index = start
  return segments.map((segment, i) => {
    const text = segment.kind === 'text' ? segment.text : segment.word
    const first = index
    index += reading ? countWords(text) : 0
    const content = reading ? <Words text={text} start={first} reading={reading} /> : text
    if (segment.kind === 'text') return <Fragment key={i}>{content}</Fragment>
    if (segment.gloss) return <GlossedTerm key={i} word={content} gloss={segment.gloss} />
    if (segment.translation) return <TranslatableTerm key={i} word={content} translation={segment.translation} messageId={messageId} place={`${part}:${i}`} />
    return <Fragment key={i}>{content}</Fragment>
  })
}

/** A hard word or phrase: dotted blue underline, its English always shown beneath. */
function GlossedTerm({ word, gloss }: { word: ReactNode; gloss: string }) {
  return (
    <span className="mx-0.5 inline-flex flex-col items-center px-0.5 align-baseline">
      <span className="font-semibold text-primary underline decoration-primary/50 decoration-dotted underline-offset-3">{word}</span>
      <span lang="en" className="-mt-1 text-label-sm leading-tight font-medium tracking-normal text-text-muted select-none">
        <span className="sr-only"> (</span>
        {gloss}
        <span className="sr-only">)</span>
      </span>
    </span>
  )
}

/** Any other word or phrase: a thin solid underline; tapping it shows its English beneath. */
function TranslatableTerm({ word, translation, messageId, place }: { word: ReactNode; translation: string; messageId?: string; place: string }) {
  const [shown, setShown] = useState(() => messageId !== undefined && isWordOpened(messageId, place))

  function toggle() {
    setShown(!shown)
    if (messageId) setWordOpened(messageId, place, !shown)
  }

  return (
    <button
      type="button"
      aria-expanded={shown}
      title={shown ? undefined : 'Show translation'}
      onClick={toggle}
      className={cn(
        'group -mx-0.5 inline-flex cursor-pointer flex-col items-center rounded-sm px-0.5 align-baseline leading-[inherit] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary-container/40',
        shown ? 'bg-container-blue-subtle' : 'hover:bg-container-blue-subtle',
      )}
    >
      <span
        className={cn(
          'underline decoration-1 underline-offset-4',
          shown ? 'decoration-primary' : 'decoration-outline-variant group-hover:decoration-primary',
        )}
      >
        {word}
      </span>
      {shown && (
        <span lang="en" className="-mt-1 text-label-sm leading-tight font-medium tracking-normal text-primary">
          <span className="sr-only"> (</span>
          {translation}
          <span className="sr-only">)</span>
        </span>
      )}
    </button>
  )
}

function Hints({ hints }: { hints: StoryPrompt['hints'] }) {
  const [open, setOpen] = useState(false)
  const panelId = useId()

  return (
    <div className="flex flex-col gap-space-sm">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((isOpen) => !isOpen)}
        className={cn(
          'inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-label-sm shadow-layer-1 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-primary-container/30',
          open
            ? 'border-pending-border bg-pending-container text-pending-text'
            : 'border-border-subtle bg-surface-pure text-text-body hover:border-pending-border hover:bg-pending-container hover:text-pending-text',
        )}
      >
        <Lightbulb className="size-3.5 text-pending-base" aria-hidden />
        Hints
        <ChevronDown className={cn('size-3.5 transition-transform', open && 'rotate-180')} aria-hidden />
      </button>

      <section id={panelId} hidden={!open} aria-label="Vocabulary and grammar hints" className="rounded-md border border-border-subtle bg-surface-pure p-3.5 shadow-layer-1">
        <p className="mb-2.5 flex items-center gap-1.5 text-label-sm tracking-wider text-text-headline uppercase">
          <Lightbulb className="size-4 text-pending-base" aria-hidden />
          Vocabulary &amp; grammar hints
        </p>
        <ul className="grid grid-cols-2 gap-space-sm">
          {hints.map((hint) => (
            <li key={hint.finnish} className="flex flex-col rounded-md border border-border-subtle bg-surface-subtle p-2.5">
              <span lang="fi" className="text-bilingual-subtext font-bold text-text-headline">
                {hint.finnish}
              </span>
              <span lang="en" className="mt-0.5 text-label-sm font-normal text-text-muted">
                {hint.english}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
