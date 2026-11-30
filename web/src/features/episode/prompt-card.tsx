import { ChevronDown, CircleHelp, Languages, Lightbulb } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { parseGlosses, parsePrompt, type TextSegment } from './prompt-text'
import type { StoryPrompt } from './types'

type PromptCardProps = {
  prompt: StoryPrompt
  number: number
  /** The turn waiting for the learner's reply. */
  active: boolean
  /** The story's closing message: no question to answer and no hints. */
  ending?: boolean
}

/** The tutor's side of a turn: the scene in Finnish with glosses, its question, the translation and hints. */
export function PromptCard({ prompt, number, active, ending = false }: PromptCardProps) {
  const { narrative, question } = useMemo(
    () => (ending ? { narrative: parseGlosses(prompt.finnish), question: null } : parsePrompt(prompt.finnish)),
    [prompt.finnish, ending],
  )
  const [showTranslation, setShowTranslation] = useState(false)
  const translationId = useId()

  return (
    <div className="mr-auto flex w-full max-w-[92%] flex-col gap-space-sm">
      <article
        aria-label={ending ? 'Story ending' : `Scene ${number}`}
        className={cn(
          'flex flex-col rounded-lg rounded-tl-sm border border-border-subtle bg-surface-pure p-space-md shadow-layer-1',
          active && 'ring-1 ring-primary/20',
        )}
      >
        <header className="mb-2.5 flex items-center justify-between gap-space-sm border-b border-surface-muted pb-2">
          <h3 className="flex min-w-0 items-center gap-1.5 text-label-sm tracking-wider text-text-headline uppercase">
            <span className={cn('size-2 shrink-0 rounded-full bg-primary', active && 'motion-safe:animate-pulse')} aria-hidden />
            <span className="truncate">{ending ? 'Story ending' : 'Scene narrative'}</span>
          </h3>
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
        </header>

        <p lang="fi" className="text-body-lg leading-[2.4] text-text-headline">
          <Segments segments={narrative} />
        </p>

        {question && (
          <div className="mt-2 flex items-center justify-between gap-space-sm rounded-md border border-container-blue-soft bg-container-blue-subtle p-3">
            <p lang="fi" className="flex flex-wrap items-baseline gap-x-1.5 text-body-lg leading-[2] font-bold text-text-headline">
              <span className="rounded-sm bg-primary px-1.5 py-0.5 text-label-sm tracking-wider text-on-primary uppercase" lang="fi">
                Kysymys
              </span>
              <span>
                <Segments segments={question} />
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

function Segments({ segments }: { segments: TextSegment[] }) {
  return segments.map((segment, i) => {
    if (segment.kind === 'text') return segment.text
    if (segment.gloss) return <GlossedTerm key={i} word={segment.word} gloss={segment.gloss} />
    if (segment.translation) return <TranslatableTerm key={i} word={segment.word} translation={segment.translation} />
    return segment.word
  })
}

/** A hard word or phrase: dotted blue underline, its English always shown beneath. */
function GlossedTerm({ word, gloss }: { word: string; gloss: string }) {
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
function TranslatableTerm({ word, translation }: { word: string; translation: string }) {
  const [shown, setShown] = useState(false)

  return (
    <button
      type="button"
      aria-expanded={shown}
      title={shown ? undefined : 'Show translation'}
      onClick={() => setShown((isShown) => !isShown)}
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
