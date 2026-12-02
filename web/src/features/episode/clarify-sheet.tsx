import { ArrowRight, Bot, CircleAlert, MessageCircleQuestionMark, SendHorizontal, X } from 'lucide-react'
import { useEffect, useRef, type FormEvent } from 'react'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import { MAX_QUESTION_LENGTH, validQuestion } from './api'
import { RichText } from './feedback-card'
import { TONES } from './feedback-tones'
import { Markdown } from './markdown'
import type { Clarification } from './use-clarifications'
import type { Feedback, Turn } from './types'

type ClarifySheetProps = {
  /** The reply being asked about; the sheet is closed when there is none. */
  response: Turn['response']
  /** The turn's number in the story. */
  number: number
  clarification: Clarification
  onDraftChange: (draft: string) => void
  onAsk: (question: string) => void
  onClose: () => void
  /** Pixels of the bottom of the screen the on-screen keyboard covers. */
  keyboardInset: number
}

/**
 * `Active Episode - Clarification Chat Popup`: ask the tutor about the review of
 * one of your replies. Every question is answered on its own, so the thread is a
 * list of separate questions rather than a conversation.
 */
export function ClarifySheet({ response, number, clarification, onDraftChange, onAsk, onClose, keyboardInset }: ClarifySheetProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const { thread, pending, draft, error, unavailable } = clarification

  // Keep the newest question or answer in view.
  useEffect(() => {
    endRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' })
  }, [thread.length, pending, error])

  function submit(event: FormEvent) {
    event.preventDefault()
    if (validQuestion(draft) && pending == null && !unavailable) onAsk(draft)
  }

  const feedback = response?.feedback
  const blocked = pending != null || unavailable

  return (
    <Sheet open={response != null} onOpenChange={(open) => !open && onClose()}>
      {response && (
        <SheetContent
          // The sheet stays a card over the page: the question box rises with the keyboard.
          className="overflow-hidden"
          style={
            keyboardInset > 0
              ? { bottom: `calc(0.5rem + ${keyboardInset}px)`, maxHeight: `calc(100dvh - ${keyboardInset}px - 5rem - env(safe-area-inset-top))` }
              : undefined
          }
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            inputRef.current?.focus({ preventScroll: true })
          }}
        >
          <header className="flex shrink-0 items-center justify-between gap-space-sm border-b border-border-subtle bg-surface-pure px-space-md py-3.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-container-blue-soft bg-container-blue-subtle text-primary">
                <MessageCircleQuestionMark className="size-4.5" aria-hidden />
              </span>
              <div className="flex min-w-0 flex-col">
                <span className="flex items-center gap-1.5">
                  <SheetTitle className="text-body-md font-extrabold tracking-tight text-text-headline">Clarification &amp; Q&amp;A</SheetTitle>
                  <span className="rounded-sm border border-container-blue-soft bg-container-blue-subtle px-1.5 text-label-sm tracking-wider text-primary uppercase">AI Tutor</span>
                </span>
                <SheetDescription className="text-label-md font-normal text-text-muted">Turn {number} feedback</SheetDescription>
              </div>
            </div>
            <SheetClose
              aria-label="Close"
              className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-surface-muted text-text-muted transition-colors outline-none hover:bg-container-blue-soft hover:text-text-headline focus-visible:ring-3 focus-visible:ring-primary-container/30"
            >
              <X className="size-4.5" aria-hidden />
            </SheetClose>
          </header>

          <div className="flex min-h-0 flex-1 flex-col gap-space-md overflow-y-auto overscroll-contain bg-surface-subtle p-space-md">
            <FeedbackSummary text={response.text} feedback={feedback} />

            {thread.length === 0 && pending == null && (
              <p className="px-1 text-center text-label-md font-normal text-text-muted">
                Ask anything about this feedback: why a word changed its form, what a case does, or how else you could say it.
              </p>
            )}

            {thread.map((exchange, i) => (
              <div key={i} className="flex flex-col gap-space-sm">
                <QuestionBubble text={exchange.question} />
                <AnswerBubble text={exchange.answer} />
              </div>
            ))}

            {pending != null && (
              <div className="flex flex-col gap-space-sm">
                <QuestionBubble text={pending} />
                <div role="status" className="mr-auto flex items-center gap-2 rounded-lg rounded-tl-sm border border-border-subtle bg-surface-pure px-4 py-3 shadow-layer-1">
                  <span className="flex gap-1" aria-hidden>
                    {[0, 150, 300].map((delay) => (
                      <span key={delay} className="size-1.5 rounded-full bg-primary motion-safe:animate-bounce" style={{ animationDelay: `${delay}ms` }} />
                    ))}
                  </span>
                  <span className="text-label-md text-text-muted">Tutor is thinking… this can take a little while</span>
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <div className="shrink-0 border-t border-border-subtle bg-surface-pure p-3">
            {error && (
              <p role="alert" className="mb-space-sm flex items-start gap-1.5 rounded-md border border-error-base/20 bg-error-container px-3 py-2 text-label-md text-on-error-container">
                <CircleAlert className="mt-px size-4 shrink-0 text-error-base" aria-hidden />
                {error}
              </p>
            )}
            <form onSubmit={submit} className="flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface-subtle p-1.5 shadow-layer-1">
              <input
                ref={inputRef}
                type="text"
                aria-label="Your question about this feedback"
                placeholder="Ask a question in English or Finnish…"
                autoComplete="off"
                maxLength={MAX_QUESTION_LENGTH}
                value={draft}
                onChange={(event) => onDraftChange(event.target.value)}
                disabled={blocked}
                className="min-w-0 flex-1 bg-transparent px-2 text-body-md font-medium text-text-headline outline-none placeholder:text-text-muted disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={blocked || !validQuestion(draft)}
                className="flex h-9 shrink-0 cursor-pointer items-center gap-1 rounded-md bg-text-headline px-3.5 text-label-md text-on-primary shadow-layer-1 transition-all outline-none hover:bg-inverse-surface focus-visible:ring-3 focus-visible:ring-primary-container/30 active:scale-95 disabled:cursor-default disabled:opacity-50"
              >
                {pending != null ? 'Asking…' : 'Ask'}
                <SendHorizontal className="size-3.5" aria-hidden />
              </button>
            </form>
            <p className="px-1 pt-1.5 text-label-sm font-normal tracking-normal text-text-muted">
              Each question is answered on its own, so say what you're following up on.
            </p>
          </div>
        </SheetContent>
      )}
    </Sheet>
  )
}

/** Which message the questions are about: what the learner said, and what the tutor made of it. */
function FeedbackSummary({ text, feedback }: { text: string; feedback?: Feedback }) {
  const tone = feedback && TONES[feedback.result]
  const Icon = tone?.icon
  const correction = feedback?.error?.corrections[0]

  return (
    <section aria-label="Feedback being asked about" className="flex flex-col gap-1.5 rounded-md border border-border-subtle bg-surface-pure p-3 shadow-layer-1">
      <div className="flex items-center justify-between gap-space-sm">
        <span className="flex items-center gap-1 text-label-sm tracking-wider text-text-muted uppercase">You said</span>
        {tone && Icon && (
          <span className={cn('flex items-center gap-0.5 text-label-sm tracking-wider uppercase', tone.statusClass)}>
            <Icon className="size-3.5" aria-hidden />
            {tone.status}
          </span>
        )}
      </div>
      <p lang="fi" className="text-body-md font-semibold text-text-headline">
        “{text}”
      </p>
      {correction && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-label-md font-normal">
          <span lang="fi" className="text-error-base line-through">
            {feedback.error!.mistake}
          </span>
          <ArrowRight className="size-3.5 text-text-muted" aria-hidden />
          <span lang="fi" className="rounded-sm border border-success-base/25 bg-success-container px-1.5 py-0.5 font-bold text-text-headline">
            {correction.finnish}
          </span>
        </p>
      )}
      {feedback && (feedback.message || feedback.headline) && (
        <p className="text-label-md leading-relaxed font-normal text-text-body">
          <RichText text={feedback.message || feedback.headline} />
        </p>
      )}
    </section>
  )
}

function QuestionBubble({ text }: { text: string }) {
  return (
    <p className="ml-auto max-w-[85%] rounded-lg rounded-tr-sm bg-text-headline px-3.5 py-2.5 text-body-md font-medium whitespace-pre-line text-on-primary shadow-layer-1">
      {text}
    </p>
  )
}

function AnswerBubble({ text }: { text: string }) {
  return (
    <div className="mr-auto flex max-w-[92%] items-start gap-2">
      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary shadow-layer-1">
        <Bot className="size-3.5" aria-hidden />
      </span>
      <div lang="en" className="min-w-0 rounded-lg rounded-tl-sm border border-border-subtle bg-surface-pure px-3.5 py-3 shadow-layer-1">
        <Markdown text={text} className="text-body-md text-text-body" />
      </div>
    </div>
  )
}
