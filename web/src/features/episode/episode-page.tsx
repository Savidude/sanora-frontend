import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import { ArrowLeft, BookOpenText, ChevronDown, CircleAlert, Medal, RotateCw, SendHorizontal, Volume2 } from 'lucide-react'
import { Fragment, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { calendarQuery } from '@/features/calendar/api'
import { formatDayMonth, formatLongDate, toDateKey } from '@/features/calendar/dates'
import { showAward } from '@/features/xp/api'
import { noteLevelBefore } from '@/features/xp/level-up'
import { StoryXp } from '@/features/xp/story-xp'
import type { XpAward } from '@/features/xp/types'
import { XpToast, type XpToastContent } from '@/features/xp/xp-toast'
import { useKeyboardInset } from '@/lib/use-keyboard-inset'
import { cn } from '@/lib/utils'
import { applyReading, episodeKey, episodeQuery, readingXpOf, recordReading, storyClips, storyXp } from './api'
import { ClarifySheet } from './clarify-sheet'
import { ResponseBubble, type ClarifyControl } from './feedback-card'
import { PromptCard, type NarrationControl, type ReadAloudControl } from './prompt-card'
import { ReadAloudDock } from './read-aloud/read-aloud-dock'
import { markSeen, seen } from './read-aloud/first-use'
import { ReadAloudIntro } from './read-aloud/read-aloud-intro'
import { useReadAloud } from './read-aloud/use-read-aloud'
import { StoryAudioDock } from './story-audio-dock'
import type { Episode } from './types'
import { useClarifications, type Clarification } from './use-clarifications'
import { useNarration } from './use-narration'
import { useStoryAudio, type StoryAudioView } from './use-story-audio'
import { useTurn, type TurnStep } from './use-turn'

const route = getRouteApi('/_authenticated/story/$date')

/** `Active Episode - Compact Gloss Vocabulary`: playing through a day's story, turn by turn. */
export function EpisodePage() {
  const { date } = route.useParams()
  const { session } = route.useSearch()
  const queryClient = useQueryClient()

  // The title and opening scene come from the calendar (usually already cached).
  const story = useQuery({ ...calendarQuery(date.slice(0, 7)), select: (stories) => stories.find((s) => s.date === date) }).data
  // A story in progress comes back from its history; otherwise the story starts afresh.
  const episode = useQuery(episodeQuery(date, session))

  const data = episode.data
  const navigate = route.useNavigate()

  // Once a new story has started, put its session in the URL (keeping the
  // conversation cached under it), so reloading the page resumes it.
  useEffect(() => {
    if (session || !data) return
    queryClient.setQueryData(episodeKey(date, data.sessionId), data)
    void navigate({ search: { session: data.sessionId }, replace: true })
  }, [session, data, date, queryClient, navigate])

  const [draft, setDraft] = useState('')
  // A reply that wasn't processed goes back in the box; it's never resent for the learner.
  const turn = useTurn({ date, session, episode: data, onReplyReturned: (reply) => setDraft((current) => current || reply), onAward })

  const [xpToast, setXpToast] = useState<XpToastContent>()
  // The learner has replied on this visit, rather than only opening a story played before.
  const [played, setPlayed] = useState(false)

  function onAward(award: XpAward) {
    noteLevelBefore(award)
    void showAward(queryClient, award)
    // Nothing earned isn't explained by the backend (a repeat, off topic, too many mistakes), so it isn't mentioned.
    if (award.earned > 0) showXpToast(award.earned)
  }

  const showXpToast = (earned: number) => setXpToast((last) => ({ id: (last?.id ?? 0) + 1, earned }))

  function submit(event: FormEvent) {
    event.preventDefault()
    const text = draft.trim()
    if (!text || turn.busy) return
    setDraft('')
    setPlayed(true)
    void turn.send(text)
  }

  // Lifts the reply box above the phone's keyboard, which otherwise covers it.
  const keyboardInset = useKeyboardInset()

  // Questions about reviews are kept here, so they carry on while the story does and outlast the popup.
  const clarifications = useClarifications(data?.sessionId)
  const [clarifying, setClarifying] = useState<string>()
  const clarifiedIndex = data?.turns.findIndex((t) => clarifying != null && t.response?.messageId === clarifying) ?? -1
  const clarifiedResponse = clarifiedIndex >= 0 ? data?.turns[clarifiedIndex].response : undefined

  // Reading scenes aloud: the first time, a word about the microphone comes first.
  const readAloud = useReadAloud(data?.turns.length ?? 0, (key, wordsRead) => void awardReading(key, wordsRead))
  const [readingXp, setReadingXp] = useState<number>()

  /** Has a scene that was read to its end awarded. The reading itself went well, so a failure isn't mentioned. */
  async function awardReading(key: string, wordsRead: number) {
    setReadingXp(undefined)
    const messageId = data?.turns.find((_, i) => sceneKey(i) === key)?.prompt.messageId
    if (!data || !messageId) return
    try {
      const award = await recordReading(data.sessionId, messageId, wordsRead)
      const cacheKey = episodeKey(date, session)
      // Not `award.earned`, which is 0 if a first try did work but its answer was lost.
      const earned = award.scene_xp - readingXpOf(queryClient.getQueryData<Episode>(cacheKey), messageId)
      queryClient.setQueryData<Episode>(cacheKey, (current) => current && applyReading(current, messageId, award.scene_xp))
      noteLevelBefore(award)
      void showAward(queryClient, award)
      if (earned <= 0) return
      // "Nicely read!" shows it, or the usual toast if that has gone.
      if (readAloud.isShowingDone(key)) setReadingXp(earned)
      else showXpToast(earned)
    } catch {
      // No XP this time; reading the scene again can still earn it.
    }
  }

  // Listening to scenes: one plays at a time, and a new turn stops it.
  const narration = useNarration(data?.sessionId, data?.turns.length ?? 0)
  const narrationOf = (messageId: string): NarrationControl => ({
    ...narration.of(messageId),
    // The microphone and the narration would hear each other: only one at a time.
    onToggle: () => {
      readAloud.stop()
      narration.toggle(messageId)
    },
    onSpeedChange: narration.setSpeed,
  })

  // Listening to the whole story once it is complete.
  const clips = useMemo(() => (data?.complete ? storyClips(data) : []), [data])
  const storyAudio = useStoryAudio(clips, narration)

  const [intro, setIntro] = useState<{ key: string; words: string[] }>()
  const [tipDismissed, setTipDismissed] = useState(() => seen('tip'))
  const dismissTip = () => {
    markSeen('tip')
    setTipDismissed(true)
  }
  const startReading = (key: string, words: string[]) => {
    narration.stop()
    readAloud.toggle(key, words)
  }
  const readAloudOf = (key: string, offerTip: boolean): ReadAloudControl | undefined =>
    readAloud.supported
      ? {
          view: readAloud.of(key),
          onToggle: (words) => {
            dismissTip()
            if (readAloud.of(key).phase === 'listening') readAloud.stop()
            else if (!seen('intro')) setIntro({ key, words })
            else startReading(key, words)
          },
          tip: offerTip && !tipDismissed ? { onDismiss: dismissTip } : undefined,
        }
      : undefined

  return (
    <div
      className="flex min-h-dvh flex-col bg-surface-subtle"
      style={{ '--keyboard-inset': `${keyboardInset}px` } as CSSProperties}
    >
      <EpisodeHeader date={date} title={story?.title} episode={data} />

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 px-3.5 pt-[calc(5.5rem+env(safe-area-inset-top))] pb-[calc(9rem+env(safe-area-inset-bottom)+var(--keyboard-inset))]"
        style={readAloud.active || storyAudio.view ? { paddingBottom: 'calc(16rem + env(safe-area-inset-bottom))' } : undefined}
      >
        {episode.isPending ? (
          <EpisodeSkeleton resuming={session != null} />
        ) : episode.isError ? (
          <section role="alert" className="flex flex-col items-center gap-space-sm rounded-md bg-surface-pure p-space-lg text-center shadow-layer-1">
            <CircleAlert className="size-6 text-error-base" aria-hidden />
            <h2 className="text-body-lg font-semibold text-text-headline">
              {session ? "Couldn't load your progress" : "Couldn't start this story"}
            </h2>
            <p className="text-body-md text-text-muted">{episode.error.message}</p>
            <div className="flex flex-wrap justify-center gap-space-sm">
              <Button variant="secondary" size="sm" onClick={() => void episode.refetch()} disabled={episode.isFetching}>
                <RotateCw className="size-4" aria-hidden />
                Try again
              </Button>
              {session && (
                <Button variant="secondary" size="sm" asChild>
                  <Link to="/story/$date" params={{ date }} search={{}}>
                    Start from the beginning
                  </Link>
                </Button>
              )}
            </div>
          </section>
        ) : (
          <Conversation
            episode={episode.data}
            justPlayed={played}
            prologue={story?.scenario}
            turn={turn.turn}
            advanceError={turn.advanceError}
            onRetryAdvance={() => void turn.retryAdvance()}
            clarifications={clarifications.of}
            onClarify={setClarifying}
            narration={narrationOf}
            readAloud={readAloudOf}
            listening={storyAudio.view}
            onListen={
              clips.length > 0
                ? () => {
                    readAloud.stop()
                    storyAudio.start()
                  }
                : undefined
            }
          />
        )}
      </main>

      <ClarifySheet
        response={clarifiedResponse}
        number={clarifiedIndex + 1}
        clarification={clarifications.of(clarifying ?? '')}
        onDraftChange={(draft) => clarifying && clarifications.setDraft(clarifying, draft)}
        onAsk={(question) => clarifying && void clarifications.ask(clarifying, question)}
        onClose={() => setClarifying(undefined)}
        keyboardInset={keyboardInset}
      />

      <ReadAloudIntro
        open={intro !== undefined}
        onAllow={() => {
          if (intro) startReading(intro.key, intro.words)
          setIntro(undefined)
        }}
        onClose={() => setIntro(undefined)}
      />

      {readAloud.active && <ReadAloudDock view={readAloud.active} earned={readingXp} onStop={readAloud.stop} onSkip={readAloud.skip} onRetry={readAloud.retry} />}

      {storyAudio.view && (
        <StoryAudioDock
          view={storyAudio.view}
          speed={narration.speed}
          onSpeedChange={narration.setSpeed}
          onToggle={storyAudio.toggle}
          onPrevious={storyAudio.previous}
          onNext={storyAudio.next}
          onClose={storyAudio.close}
          subscribeProgress={narration.subscribeProgress}
          getProgress={narration.getProgress}
        />
      )}

      {data && !data.complete && !readAloud.active && (
        <ReplyDock
          draft={draft}
          onDraftChange={setDraft}
          onSubmit={submit}
          busy={turn.busy}
          sending={turn.turn.step === 'reviewing'}
          error={turn.sendError}
          keyboardOpen={keyboardInset > 0}
          xpToast={xpToast}
          onXpToastDone={() => setXpToast(undefined)}
        />
      )}
    </div>
  )
}

function EpisodeHeader({ date, title, episode }: { date: string; title?: string; episode?: Episode }) {
  const total = episode?.totalTurns
  // The percentage is shown by default; the pill toggles to the turn count.
  const [showTurns, setShowTurns] = useState(false)
  const percent = !episode || !total ? 0 : episode.complete ? 100 : Math.round((Math.max(episode.currentState - 1, 0) / total) * 100)

  return (
    <header className="fixed inset-x-0 top-0 z-40 border-b border-border-subtle bg-surface-pure/95 pt-[env(safe-area-inset-top)] shadow-layer-1 backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-xl items-center justify-between gap-space-sm px-space-md">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            to="/"
            aria-label="Back to calendar"
            className="flex size-9 shrink-0 items-center justify-center rounded-full text-text-body transition-colors outline-none hover:bg-surface-muted hover:text-text-headline focus-visible:ring-3 focus-visible:ring-primary-container/30 active:scale-95"
          >
            <ArrowLeft className="size-5" aria-hidden />
          </Link>
          <div className="flex min-w-0 flex-col">
            <p className="flex items-center gap-1.5 text-label-sm tracking-widest text-primary uppercase">
              <span className="size-1.5 rounded-full bg-primary-container motion-safe:animate-pulse" aria-hidden />
              <time dateTime={date}>{formatLongDate(date)}</time>
            </p>
            <h1 className="truncate text-body-lg font-extrabold tracking-tight text-text-headline">{title ?? 'Daily Story'}</h1>
          </div>
        </div>
        {episode && total != null && (
          <button
            type="button"
            aria-label={showTurns ? 'Show progress as a percentage' : 'Show progress as a turn count'}
            onClick={() => setShowTurns((turns) => !turns)}
            className="shrink-0 cursor-pointer rounded-full border border-container-blue-soft bg-container-blue-subtle px-2.5 py-1 text-label-sm text-primary outline-none transition-all focus-visible:ring-3 focus-visible:ring-primary-container/30 active:scale-95"
          >
            {showTurns ? (episode.complete ? 'Complete' : `Turn ${Math.min(episode.currentState, total)} of ${total}`) : `${percent}%`}
          </button>
        )}
      </div>
      <div
        role="progressbar"
        aria-label="Story progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-1 w-full overflow-hidden bg-surface-muted"
      >
        <div className="h-full rounded-r-full bg-linear-to-r from-primary to-accent-electric transition-all duration-300" style={{ width: `${percent}%` }} />
      </div>
    </header>
  )
}

/** What identifies the scene of the episode's turn `index` while it is read aloud. */
const sceneKey = (index: number) => `scene-${index + 1}`

type ConversationProps = {
  episode: Episode
  /** The learner has replied on this visit. */
  justPlayed: boolean
  prologue?: string
  turn: TurnStep
  /** The story couldn't go on after the last reply. */
  advanceError?: string
  onRetryAdvance: () => void
  /** What's been asked about the review of a message. */
  clarifications: (messageId: string) => Clarification
  /** Open the popup for asking about a message's review. */
  onClarify: (messageId: string) => void
  /** The listen button of a tutor message's scene. */
  narration: (messageId: string) => NarrationControl
  /** Reading a scene aloud, by its key; the tip is offered on the scene waiting for a reply. */
  readAloud: (key: string, offerTip: boolean) => ReadAloudControl | undefined
  /** Present while the whole story is being listened to. */
  listening?: StoryAudioView
  /** Listen to the whole story. Missing if it has no audio. */
  onListen?: () => void
}

function Conversation({
  episode,
  justPlayed,
  prologue,
  turn,
  advanceError,
  onRetryAdvance,
  clarifications,
  onClarify,
  narration,
  readAloud,
  listening,
  onListen,
}: ConversationProps) {
  const pendingReply = turn.step === 'reviewing' ? turn.reply : undefined
  const latestReviewRef = useRef<HTMLDivElement>(null)
  const typingRef = useRef<HTMLDivElement>(null)
  const lastAnswered = episode.turns.findLastIndex((turn) => turn.response)

  // When a review arrives, scroll so it sits at the top with the next scene below it.
  useEffect(() => {
    if (lastAnswered >= 0) latestReviewRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }, [lastAnswered])

  useEffect(() => {
    if (pendingReply != null) typingRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' })
  }, [pendingReply])

  // While the story is listened to, keep the message being played in view.
  const playingId = listening && listening.phase !== 'ended' ? listening.clips[listening.step].id : undefined
  const playingRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!playingId) return
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    playingRef.current?.scrollIntoView?.({ behavior: still ? 'auto' : 'smooth', block: 'start' })
  }, [playingId])

  return (
    <>
      {prologue && <PrologueCard text={prologue} />}

      {episode.turns.map((turn, i) => {
        const isOpen = !turn.response && !episode.complete
        // Once the story is complete, its last message is the ending rather than a question.
        const isEnding = !turn.response && episode.complete
        // The conversation always runs from the story's beginning, so turn i is story state i + 1.
        const number = i + 1
        // Only reviews the backend stored a message for can be asked about.
        const messageId = turn.response?.messageId
        const scenePlaying = playingId !== undefined && turn.prompt.messageId === playingId
        const replyPlaying = playingId !== undefined && messageId === playingId
        const clarify = messageId ? clarifyControl(messageId, clarifications(messageId), onClarify) : undefined
        return (
          <Fragment key={i}>
            <div className="flex flex-col gap-5">
              <TurnDivider label={isEnding ? 'The end' : `Turn ${number} • Read & respond`} />
              {/* Always the same card, so the translations the learner opened stay open. */}
              <div ref={scenePlaying ? playingRef : undefined} className="scroll-mt-24">
                <PromptCard
                  prompt={turn.prompt}
                  number={number}
                  active={isOpen}
                  ending={isEnding}
                  narration={turn.prompt.messageId && !listening ? narration(turn.prompt.messageId) : undefined}
                  readAloud={listening ? undefined : readAloud(sceneKey(i), isOpen)}
                  playing={scenePlaying}
                />
              </div>
            </div>
            {turn.response && (
              <div ref={i === lastAnswered ? latestReviewRef : undefined} className="scroll-mt-24">
                {/* Leaves the end of the scene it answers in view. */}
                <div ref={replyPlaying ? playingRef : undefined} className="scroll-mt-48">
                  <ResponseBubble
                    text={turn.response.text}
                    feedback={turn.response.feedback}
                    clarify={clarify}
                    listening={listening !== undefined}
                    playing={replyPlaying}
                  />
                </div>
              </div>
            )}
          </Fragment>
        )
      })}

      {pendingReply != null && (
        <div ref={typingRef} className="flex scroll-mb-40 flex-col gap-space-sm">
          <div className="ml-auto flex max-w-[88%] flex-col items-end gap-1.5">
            <p className="pr-1 text-label-sm tracking-wider text-text-muted uppercase">You said</p>
            <p lang="fi" className="rounded-lg rounded-tr-sm bg-text-headline px-4 py-3 text-body-lg font-semibold text-on-primary opacity-80 shadow-layer-1">
              “{pendingReply}”
            </p>
          </div>
          <TypingIndicator label="Tutor is reading your reply…" />
        </div>
      )}

      {turn.step === 'advancing' && <TypingIndicator label="Tutor is writing…" />}

      {advanceError && (
        <section role="alert" className="flex flex-col items-center gap-space-sm rounded-md bg-surface-pure p-space-md text-center shadow-layer-1">
          <CircleAlert className="size-5 text-error-base" aria-hidden />
          <p className="text-body-md font-semibold text-text-headline">Couldn't get the next part of the story</p>
          <p className="text-label-md font-normal text-text-muted">{advanceError}</p>
          <Button variant="secondary" size="sm" onClick={onRetryAdvance}>
            <RotateCw className="size-4" aria-hidden />
            Retry
          </Button>
        </section>
      )}

      {episode.complete && (
        <StoryComplete
          turns={episode.totalTurns}
          xpEarned={storyXp(episode)}
          justPlayed={justPlayed}
          replayUntil={episode.replayUntil}
          listening={listening !== undefined}
          onListen={onListen}
        />
      )}
    </>
  )
}

function clarifyControl(messageId: string, { thread, pending, unavailable }: Clarification, onOpen: (messageId: string) => void): ClarifyControl {
  return { onOpen: () => onOpen(messageId), disabled: unavailable === true, count: thread.length, pending: pending != null }
}

function PrologueCard({ text }: { text: string }) {
  const [open, setOpen] = useState(true)
  const bodyId = useId()

  return (
    <section className="mt-space-sm overflow-hidden rounded-lg border border-border-subtle bg-surface-pure shadow-layer-1 ring-1 ring-primary/20">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen((isOpen) => !isOpen)}
          className="flex w-full cursor-pointer items-center justify-between gap-space-sm border-b border-surface-muted p-3.5 pb-2.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-primary-container/30 focus-visible:ring-inset"
        >
          <span className="flex items-center gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-container-blue-soft bg-container-blue-subtle text-primary">
              <BookOpenText className="size-4.5" aria-hidden />
            </span>
            <span className="text-label-sm tracking-wider text-primary uppercase">Background story (prologue)</span>
          </span>
          <ChevronDown className={cn('size-4.5 shrink-0 text-text-body transition-transform', open && 'rotate-180')} aria-hidden />
        </button>
      </h2>
      <div id={bodyId} hidden={!open} className="bg-surface-subtle px-4 py-3.5">
        <blockquote lang="en" className="border-l-2 border-primary pl-3.5 text-body-md leading-relaxed text-text-body italic">
          {text}
        </blockquote>
      </div>
    </section>
  )
}

function TurnDivider({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center gap-space-sm py-1">
      <span className="h-px flex-1 bg-border-subtle" aria-hidden />
      <h2 className="rounded-full bg-surface-muted px-2 py-0.5 text-label-sm tracking-widest text-text-muted uppercase">
        {label}
      </h2>
      <span className="h-px flex-1 bg-border-subtle" aria-hidden />
    </div>
  )
}

function TypingIndicator({ label }: { label: string }) {
  return (
    <div role="status" className="mr-auto flex items-center gap-2 rounded-lg rounded-tl-sm border border-border-subtle bg-surface-pure px-4 py-3 shadow-layer-1">
      <span className="flex gap-1" aria-hidden>
        {[0, 150, 300].map((delay) => (
          <span key={delay} className="size-1.5 rounded-full bg-primary motion-safe:animate-bounce" style={{ animationDelay: `${delay}ms` }} />
        ))}
      </span>
      <span className="text-label-md text-text-muted">{label}</span>
    </div>
  )
}

type StoryCompleteProps = {
  turns: number
  xpEarned: number
  justPlayed: boolean
  replayUntil?: string | null
  /** The story is being listened to, so the card is out of the way. */
  listening: boolean
  onListen?: () => void
}

function StoryComplete({ turns, xpEarned, justPlayed, replayUntil, listening, onListen }: StoryCompleteProps) {
  const cardRef = useRef<HTMLElement>(null)
  const listenRef = useRef<HTMLButtonElement>(null)

  // Closing the player comes back to this card.
  const wasListening = useRef(false)
  useEffect(() => {
    if (wasListening.current && !listening) {
      cardRef.current?.scrollIntoView?.({ block: 'center' })
      listenRef.current?.focus({ preventScroll: true })
    }
    wasListening.current = listening
  }, [listening])

  const endsAt = replayUntil ? new Date(replayUntil) : undefined
  // As of when the card appeared; the backend has the last word.
  const [now] = useState(() => Date.now())
  const canListen = onListen !== undefined && endsAt !== undefined && endsAt.getTime() > now

  return (
    // Hidden rather than removed, so a level-up isn't celebrated again.
    <section ref={cardRef} hidden={listening} className="flex flex-col items-center gap-space-sm rounded-lg border border-container-blue-soft bg-surface-pure p-space-lg text-center shadow-layer-2">
      <span className="flex size-11 items-center justify-center rounded-full bg-container-blue-subtle text-primary">
        <Medal className="size-6" aria-hidden />
      </span>
      <h2 className="text-headline-md text-text-headline">Story complete</h2>
      <p className="text-body-md text-text-muted">You finished all {turns} turns. Hienoa työtä!</p>
      <StoryXp earned={xpEarned} justPlayed={justPlayed} />
      {canListen ? (
        <>
          <Button ref={listenRef} className="mt-space-xs w-full shadow-layer-2" onClick={onListen}>
            <Volume2 className="size-4.5" aria-hidden />
            Listen to your story
          </Button>
          <p className="mb-space-sm text-bilingual-subtext font-normal text-balance text-text-muted">
            Hear the whole conversation. Available until {formatDayMonth(toDateKey(endsAt))}.
          </p>
        </>
      ) : (
        // An older backend doesn't say, and can't play stories.
        replayUntil !== undefined && (
          <p className="mb-space-sm text-bilingual-subtext font-normal text-text-muted">
            Listening isn't available for this story. You can listen to a story for 7 days after you start it.
          </p>
        )
      )}
      <Button asChild variant={canListen ? 'secondary' : undefined} className="mt-space-xs w-full shadow-layer-2">
        <Link to="/">
          <ArrowLeft className="size-4.5" aria-hidden />
          Back to Calendar
        </Link>
      </Button>
    </section>
  )
}

function EpisodeSkeleton({ resuming }: { resuming: boolean }) {
  return (
    <div role="status" className="flex flex-col gap-5">
      <p className="flex items-center justify-center gap-space-sm text-label-md text-text-muted">
        <span className="size-1.5 rounded-full bg-primary motion-safe:animate-pulse" aria-hidden />
        {resuming ? 'Loading your progress…' : 'Setting the scene…'}
      </p>
      <div className="flex flex-col gap-5 motion-safe:animate-pulse" aria-hidden>
      <div className="h-16 rounded-lg bg-surface-pure shadow-layer-1" />
      <div className="mx-auto h-4 w-40 rounded-full bg-surface-muted" />
      <div className="flex w-[92%] flex-col gap-3 rounded-lg bg-surface-pure p-space-md shadow-layer-1">
        <div className="h-3 w-1/3 rounded-full bg-surface-muted" />
        <div className="h-4 w-full rounded-full bg-surface-muted" />
        <div className="h-4 w-5/6 rounded-full bg-surface-muted" />
        <div className="h-4 w-2/3 rounded-full bg-surface-muted" />
        <div className="h-12 rounded-md bg-container-blue-subtle" />
      </div>
      </div>
    </div>
  )
}

type ReplyDockProps = {
  draft: string
  onDraftChange: (draft: string) => void
  onSubmit: (event: FormEvent) => void
  /** No reply can be sent until the turn in progress is over. */
  busy: boolean
  /** The reply is being reviewed. */
  sending: boolean
  error?: string
  /** The keyboard covers the home indicator, so the safe-area padding isn't needed. */
  keyboardOpen: boolean
  /** What the last reply earned, while it is being shown. */
  xpToast?: XpToastContent
  onXpToastDone: () => void
}

function ReplyDock({ draft, onDraftChange, onSubmit, busy, sending, error, keyboardOpen, xpToast, onXpToastDone }: ReplyDockProps) {
  return (
    <div
      className={cn(
        'pointer-events-none fixed inset-x-0 bottom-(--keyboard-inset) z-30 bg-linear-to-t from-surface-pure via-surface-pure/95 to-surface-pure/0 px-3 pt-6',
        keyboardOpen ? 'pb-2' : 'pb-[calc(0.625rem+env(safe-area-inset-bottom))]',
      )}
    >
      <div className="pointer-events-auto relative mx-auto flex max-w-xl flex-col gap-space-sm">
        <XpToast toast={xpToast} onDone={onXpToastDone} />
        {error && (
          <p role="alert" className="flex items-center gap-1.5 rounded-md border border-error-base/20 bg-error-container px-3 py-2 text-label-md text-on-error-container">
            <CircleAlert className="size-4 shrink-0 text-error-base" aria-hidden />
            {error}
          </p>
        )}
        <form onSubmit={onSubmit} className="flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface-pure p-1.5 shadow-layer-3">
          <input
            type="text"
            lang="fi"
            aria-label="Your reply in Finnish"
            placeholder="Type your reply in Finnish…"
            autoComplete="off"
            autoCapitalize="sentences"
            value={draft}
            onChange={(event) => onDraftChange(event.target.value)}
            disabled={busy}
            className="min-w-0 flex-1 bg-transparent px-2.5 text-body-md font-medium text-text-headline outline-none placeholder:text-text-muted disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={busy || draft.trim() === ''}
            className="flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-md bg-text-headline px-4 text-label-md text-on-primary shadow-layer-1 transition-all outline-none hover:bg-inverse-surface focus-visible:ring-3 focus-visible:ring-primary-container/30 active:scale-95 disabled:cursor-default disabled:opacity-50"
          >
            {sending ? 'Sending…' : 'Send'}
            <SendHorizontal className="size-4" aria-hidden />
          </button>
        </form>
      </div>
    </div>
  )
}
