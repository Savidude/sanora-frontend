import { BookOpenText, ChevronDown, CircleCheck, Languages, MessageCircleQuestionMark, Volume2 } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { wrongWords } from './api'
import { TONES } from './feedback-tones'
import type { Feedback } from './types'

/** The ask-about-this icon on a review: opens the clarification popup for that message. */
export type ClarifyControl = {
  onOpen: () => void
  /** The backend can't explain this review (it has none stored). */
  disabled: boolean
  /** Questions answered so far. */
  count: number
  /** A question is being answered. */
  pending: boolean
}

type ResponseBubbleProps = {
  text: string
  feedback?: Feedback
  clarify?: ClarifyControl
  /** The whole story is being listened to: show what is read, which is the reply corrected. */
  listening?: boolean
  /** This reply is the one being played. */
  playing?: boolean
}

/** The learner's side of a finished turn: what they said and the tutor's verdict. */
export function ResponseBubble({ text, feedback, clarify, listening = false, playing = false }: ResponseBubbleProps) {
  const corrected = listening ? feedback?.corrected : undefined
  const tone = feedback && TONES[feedback.result]
  const StatusIcon = tone?.icon

  return (
    <div className="ml-auto flex w-full max-w-[88%] flex-col items-end gap-1.5">
      <p className="flex items-center gap-1.5 pr-1 text-label-sm tracking-wider uppercase">
        <span className="text-text-muted">{corrected ? 'You said, corrected' : 'You said'}</span>
        {playing && <Volume2 className="size-4 text-primary" aria-hidden />}
        {!listening && tone && StatusIcon && (
          <span className={cn('flex items-center gap-0.5 normal-case', tone.statusClass)}>
            <StatusIcon className="size-3.5" aria-hidden />
            {tone.status}
          </span>
        )}
      </p>
      <p
        lang="fi"
        className={cn(
          'max-w-full rounded-lg rounded-tr-sm bg-text-headline px-4 py-3 text-body-lg font-semibold text-on-primary shadow-layer-1',
          playing && 'ring-2 ring-primary-container ring-offset-2 ring-offset-surface-subtle',
        )}
      >
        “{corrected ? <MarkedCorrection text={corrected} original={text} /> : text}”
      </p>
      {corrected && (
        <p className="pr-1 text-right text-bilingual-subtext text-text-muted">
          You wrote: <span lang="fi">{text}</span>
        </p>
      )}
      {feedback?.translation && (
        <p lang="en" className="flex items-center gap-1 pr-1 text-label-md font-normal text-text-muted italic">
          <Languages className="size-3.5 shrink-0 text-primary not-italic" aria-hidden />
          {feedback.translation}
        </p>
      )}
      {/* Hidden rather than removed, so it stays open or closed as the learner left it. */}
      {feedback && (
        <div hidden={listening} className="w-full">
          <FeedbackCard feedback={feedback} clarify={clarify} />
        </div>
      )}
    </div>
  )
}

export function FeedbackCard({ feedback, clarify }: { feedback: Feedback; clarify?: ClarifyControl }) {
  const [open, setOpen] = useState(true)
  const detailId = useId()
  const tone = TONES[feedback.result]
  const Icon = tone.icon
  const { error } = feedback
  const hasDetail = feedback.message !== '' || error != null

  return (
    <section aria-label="Feedback" className={cn('mt-1 w-full overflow-hidden rounded-lg border shadow-layer-1', tone.card)}>
      <div className={cn('relative', open && tone.header)}>
        <button
          type="button"
          aria-expanded={hasDetail ? open : undefined}
          aria-controls={hasDetail ? detailId : undefined}
          disabled={!hasDetail}
          onClick={() => setOpen((isOpen) => !isOpen)}
          className={cn(
            'flex w-full cursor-pointer items-center justify-between gap-space-sm px-3.5 py-2.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-primary-container/30 focus-visible:ring-inset disabled:cursor-default',
          )}
        >
          <span className={cn('flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1', clarify && 'mr-9')}>
            <Icon className={cn('size-5 shrink-0', tone.text)} aria-hidden />
            <span className={cn('text-body-md font-extrabold', tone.text)}>{feedback.headline}</span>
            <span className={cn('rounded-full border border-current/20 bg-surface-pure/80 px-1.5 py-0.5 text-label-sm', tone.text)}>{tone.badge}</span>
          </span>
          {hasDetail && (
            <>
              <ChevronDown className={cn('size-4.5 shrink-0 transition-transform', tone.text, open && 'rotate-180')} aria-hidden />
              <span className="sr-only">{open ? 'Hide details' : 'Show details'}</span>
            </>
          )}
        </button>
        {clarify && <AskButton clarify={clarify} hasChevron={hasDetail} />}
      </div>

      {hasDetail && (
        <div id={detailId} hidden={!open} className="flex flex-col gap-3.5 p-3.5 pt-2.5">
          {feedback.message && (
            <p className="text-body-md text-text-body">
              <RichText text={feedback.message} />
            </p>
          )}

          {error && (
            <>
              <div className="flex flex-col rounded-md border border-error-base/15 bg-error-container p-3">
                <span className="text-label-sm tracking-wider text-error-base uppercase">Your mistake</span>
                <span lang="fi" className="mt-0.5 text-body-md font-semibold text-on-error-container">
                  <MarkedMistake text={error.mistake} wrongWords={error.wrongWords} />
                </span>
              </div>

              {error.corrections.length > 0 && (
                <div className="flex flex-col gap-space-sm">
                  <span className="text-label-sm tracking-wider text-primary uppercase">
                    {error.corrections.length > 1 ? 'Possible corrections' : 'Correction'}
                  </span>
                  <ul className="flex flex-col gap-space-sm">
                    {error.corrections.map((correction) => (
                      <li key={correction.finnish} className="flex flex-col rounded-md border border-container-blue-soft bg-container-blue-subtle/60 p-3">
                        <span className="flex items-center gap-1.5">
                          <CircleCheck className="size-4 shrink-0 text-primary" aria-hidden />
                          <span lang="fi" className="text-body-md font-bold text-text-headline">
                            {correction.finnish}
                          </span>
                        </span>
                        {correction.english && (
                          <span lang="en" className="pl-5.5 text-label-md font-normal text-text-muted">
                            {correction.english}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex flex-col gap-1.5 rounded-md border border-container-blue-soft bg-surface-subtle p-3">
                <span className="flex items-center gap-1.5 text-label-sm tracking-wider text-primary uppercase">
                  <BookOpenText className="size-4" aria-hidden />
                  Grammar explanation
                </span>
                <p className="text-label-md leading-relaxed font-normal text-text-body">
                  <RichText text={error.explanation} />
                </p>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  )
}

/** A quiet icon beside the verdict that opens the clarification popup for this review. */
function AskButton({ clarify: { onOpen, disabled, count, pending }, hasChevron }: { clarify: ClarifyControl; hasChevron: boolean }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={disabled}
      title={disabled ? "This feedback can't be explained" : 'Ask about this feedback'}
      className={cn(
        'absolute top-1/2 flex size-8 -translate-y-1/2 shrink-0 cursor-pointer items-center justify-center rounded-full text-text-muted transition-colors outline-none hover:bg-surface-pure/70 hover:text-primary focus-visible:ring-3 focus-visible:ring-primary-container/30 active:scale-95 disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-text-muted',
        // Sits just left of the collapse chevron.
        hasChevron ? 'right-9' : 'right-2',
      )}
    >
      <MessageCircleQuestionMark className="size-4.5" aria-hidden />
      <span className="sr-only">Ask about this feedback</span>
      {pending ? (
        <>
          <span className="absolute top-1 right-1 size-2 rounded-full bg-primary ring-2 ring-surface-pure motion-safe:animate-pulse" aria-hidden />
          <span className="sr-only">(answer on its way)</span>
        </>
      ) : (
        count > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-4 rounded-full bg-primary px-1 text-center text-[10px] leading-4 font-semibold text-on-primary ring-2 ring-surface-pure">
            {count} <span className="sr-only">answered</span>
          </span>
        )
      )}
    </button>
  )
}

const bareWord = (word: string) => word.replace(/[^\p{L}\p{M}'-]/gu, '').toLowerCase()

/** The mistaken text with each wrong word struck through. */
function MarkedMistake({ text, wrongWords }: { text: string; wrongWords: string[] }) {
  const wrong = new Set(wrongWords.map(bareWord))
  return text.split(/(\s+)/).map((part, i) =>
    wrong.has(bareWord(part)) && bareWord(part) ? (
      <del key={i} className="font-extrabold text-error-base decoration-error-base">
        {part}
      </del>
    ) : (
      part
    ),
  )
}

/** The corrected reply with each word the learner didn't write underlined. */
function MarkedCorrection({ text, original }: { text: string; original: string }) {
  const changed = new Set(wrongWords(text, [{ finnish: original }]))
  return text.split(/(\s+)/).map((part, i) =>
    changed.has(bareWord(part)) ? (
      <span key={i} data-changed className="text-tertiary-fixed-dim underline decoration-2 underline-offset-5">
        {part}
      </span>
    ) : (
      part
    ),
  )
}

/**
 * The tutor's light markdown: `backticks` around a Finnish word, `**bold**`
 * for the form to use. Anything else is plain text.
 */
export function RichText({ text }: { text: string }): ReactNode {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*)/).map((part, i) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code key={i} lang="fi" className="rounded-sm border border-container-blue-soft bg-container-blue-subtle px-1 font-sans font-semibold text-primary">
          {part.slice(1, -1)}
        </code>
      )
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={i} lang="fi" className="font-bold text-text-headline">
          {part.slice(2, -2)}
        </strong>
      )
    }
    return part
  })
}
