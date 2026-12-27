import { Check, Mic, MicOff, Square } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { normalizeWord } from './matcher'
import { TOAST_MS, type ReadAloudError, type ReadAloudView } from './use-read-aloud'

type ReadAloudDockProps = {
  view: ReadAloudView
  /** What the reading that just ended earned, once known. */
  earned?: number
  onStop: () => void
  onSkip: () => void
  /** Try listening again, after it couldn't start. */
  onRetry: () => void
}

/**
 * Takes the place of the reply box while a scene is read aloud: what's being
 * listened for, what was heard, and the way to stop. When the last word is
 * read it turns into a message that goes by itself.
 */
export function ReadAloudDock({ view, earned = 0, onStop, onSkip, onRetry }: ReadAloudDockProps) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 bg-linear-to-t from-surface-pure via-surface-pure/95 to-surface-pure/0 px-3 pt-6 pb-[calc(0.625rem+env(safe-area-inset-bottom))]">
      <div className="pointer-events-auto mx-auto max-w-xl">
        {view.phase === 'done' ? (
          <FinishedMessage view={view} earned={earned} />
        ) : view.phase === 'blocked' ? (
          <Blocked error={view.error} onRetry={onRetry} />
        ) : (
          <Listening view={view} onStop={onStop} onSkip={onSkip} />
        )}
      </div>
    </div>
  )
}

/** DESIGN.md "Layer 2": the floating bar. */
function Bar({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn('flex flex-col gap-3 rounded-lg border border-container-blue-soft bg-surface-pure p-3.5 shadow-layer-2', className)}>{children}</section>
}

function Listening({ view, onStop, onSkip }: Pick<ReadAloudDockProps, 'view' | 'onStop' | 'onSkip'>) {
  const { words, read, attempts, heard, heardTry, stuck } = view
  const target = normalizeWord(words[read] ?? '')
  const missed = attempts.length > 0

  // Part of the word reads as such (`hymy…`), whatever else was heard as it is.
  const shown = (heardWords: string[]) => heardWords.map((word) => (target.startsWith(word) && word !== target ? `${word}…` : word)).join(' ')
  const lastRead = words.slice(Math.max(0, read - 2), read).map(normalizeWord).join(' ')

  const title = stuck ? 'Take your time' : missed ? 'Not quite, try again' : 'Listening…'
  // The tries at the word; or else what was heard last, even if it was no try at it, so it's clear the microphone hears.
  const detail =
    missed && (heardTry || heard.length === 0)
      ? `Heard “${shown(attempts)}”`
      : heard.length > 0
        ? `Heard “${shown(heard)}”`
        : read === 0
          ? 'Read the scene out loud'
          : `Heard “${lastRead}”`

  return (
    <Bar>
      <div className="flex items-center gap-2.5">
        <div
          role="progressbar"
          aria-label="Words read"
          aria-valuemin={0}
          aria-valuemax={words.length}
          aria-valuenow={read}
          className="h-1.5 flex-1 overflow-hidden rounded-full bg-border-subtle"
        >
          <div className="h-full rounded-full bg-primary-container transition-all duration-200" style={{ width: `${(read / Math.max(words.length, 1)) * 100}%` }} />
        </div>
        <span className="text-label-sm text-text-muted tabular-nums">
          {read} / {words.length} words
        </span>
      </div>

      <div className="flex items-center gap-3">
        <span className="relative flex size-12 shrink-0 items-center justify-center rounded-full bg-primary-container text-on-primary">
          <span className="absolute inset-0 rounded-full bg-primary-container/25 motion-safe:animate-ping" aria-hidden />
          <Mic className="relative size-5.5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-body-md font-semibold text-text-headline">{title}</p>
          <p lang="fi" className="text-bilingual-subtext text-text-muted">
            {detail}
          </p>
        </div>
        <button
          type="button"
          onClick={onStop}
          className="flex h-12 shrink-0 cursor-pointer items-center gap-1.5 rounded border border-border-subtle bg-surface-pure px-3.5 text-label-md text-text-body transition-colors outline-none hover:border-container-blue-soft hover:bg-container-blue-subtle focus-visible:ring-3 focus-visible:ring-primary-container/30 active:scale-95"
        >
          <Square className="size-3.5 fill-error-base text-error-base" aria-hidden />
          Stop
        </button>
      </div>

      {/* Skipping is always there, not only once the learner has had a few tries. */}
      {target && (
        <div className="flex items-center gap-2.5 border-t border-surface-muted pt-2.5">
          <p className="flex-1 text-bilingual-subtext font-normal text-text-muted">
            {stuck ? (
              <>
                Say “<span lang="fi">{target}</span>” again, or skip it for now.
              </>
            ) : (
              <>
                Next word: “<span lang="fi">{target}</span>”
              </>
            )}
          </p>
          <button
            type="button"
            onClick={onSkip}
            className={cn(
              'h-11 shrink-0 cursor-pointer rounded border px-3.5 text-label-md transition-colors outline-none focus-visible:ring-3 focus-visible:ring-primary-container/30 active:scale-95',
              // Quiet until the learner is stuck, then it's the way on.
              stuck
                ? 'border-container-blue-soft bg-container-blue-subtle text-secondary hover:border-primary'
                : 'border-border-subtle bg-surface-pure text-text-body hover:border-container-blue-soft hover:bg-container-blue-subtle',
            )}
          >
            Skip word
          </button>
        </div>
      )}
    </Bar>
  )
}

const BLOCKED: Record<ReadAloudError, { title: string; detail: string; retry: boolean }> = {
  denied: { title: 'Microphone access is off', detail: 'Turn it on for this site in your browser settings, then try again.', retry: true },
  'no-microphone': { title: 'No microphone found', detail: 'Connect one or check your device settings, then try again.', retry: true },
  network: { title: "Can't reach the speech service", detail: 'Check your connection, then try again.', retry: true },
  language: { title: "Finnish isn't supported here", detail: "This browser can't recognise Finnish speech, so reading aloud isn't available.", retry: false },
}

function Blocked({ error = 'denied', onRetry }: { error?: ReadAloudError; onRetry: () => void }) {
  const { title, detail, retry } = BLOCKED[error]
  return (
    <Bar>
      <div role="alert" className="flex items-center gap-3">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full border border-error-base/20 bg-error-container text-error-base">
          <MicOff className="size-5.5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-body-md font-semibold text-text-headline">{title}</p>
          <p className="text-bilingual-subtext text-text-muted">{detail}</p>
        </div>
      </div>
      <div className="flex items-center gap-2.5 border-t border-surface-muted pt-2.5">
        <p className="flex-1 text-bilingual-subtext font-normal text-text-muted">You can still listen to the scene.</p>
        {retry && (
          <button
            type="button"
            onClick={onRetry}
            className="h-11 shrink-0 cursor-pointer rounded bg-primary-container px-3.5 text-label-md text-on-primary transition-colors outline-none hover:bg-secondary focus-visible:ring-3 focus-visible:ring-primary-container/30 active:scale-95"
          >
            Try again
          </button>
        )}
      </div>
    </Bar>
  )
}

function FinishedMessage({ view, earned }: { view: ReadAloudView; earned: number }) {
  const skipped = view.skipped.length
  return (
    <section
      role="status"
      className="relative flex items-center gap-3 overflow-hidden rounded-lg border border-success-base/25 bg-success-container p-3.5 pb-4 shadow-layer-2 motion-safe:animate-sheet-in"
    >
      <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-success-base text-on-primary">
        <Check className="size-6" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-body-lg font-bold text-success-text">Nicely read!</p>
        <p className="text-bilingual-subtext text-success-text">
          You read {view.words.length - skipped} of {view.words.length} words{skipped > 0 && ` · ${skipped} skipped`}
        </p>
      </div>
      {earned > 0 && <p className="shrink-0 text-headline-md font-extrabold whitespace-nowrap text-success-text motion-safe:animate-xp-pop">+{earned} XP</p>}
      {/* Runs down as the message goes. */}
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] bg-success-base/25">
        <span className="block h-full w-full origin-left bg-success-base motion-safe:animate-drain" style={{ animationDuration: `${TOAST_MS}ms` }} />
      </span>
    </section>
  )
}
