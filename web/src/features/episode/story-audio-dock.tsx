import { BookOpenText, LoaderCircle, Pause, Play, RotateCcw, SkipBack, SkipForward, UserRound } from 'lucide-react'
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { cn } from '@/lib/utils'
import type { NarrationSpeed } from './use-narration'
import type { StoryAudioView } from './use-story-audio'

type StoryAudioDockProps = {
  view: StoryAudioView
  speed: NarrationSpeed
  onSpeedChange: (speed: NarrationSpeed) => void
  onToggle: () => void
  onPrevious: () => void
  onNext: () => void
  onClose: () => void
  /** How far the message being played has got, 0–1. */
  subscribeProgress: (listener: () => void) => () => void
  getProgress: () => number
}

/** The player at the bottom while the learner listens to the whole story. */
export function StoryAudioDock({ view, speed, onSpeedChange, onToggle, onPrevious, onNext, onClose, subscribeProgress, getProgress }: StoryAudioDockProps) {
  const { clips, step, phase } = view
  const clip = clips[step]
  const { title, detail } = describe(view)
  const slow = speed === 0.75

  // The button that opened the player is gone, so the keyboard and screen readers carry on from here.
  const toggleRef = useRef<HTMLButtonElement>(null)
  useEffect(() => toggleRef.current?.focus({ preventScroll: true }), [])

  const toggleLabel = phase === 'ended' ? 'Listen again' : phase === 'failed' ? 'Try again' : phase === 'paused' ? 'Play' : 'Pause'
  const ToggleIcon = phase === 'ended' || phase === 'failed' ? RotateCcw : phase === 'paused' ? Play : Pause
  const PersonIcon = clip.kind === 'scene' ? BookOpenText : UserRound

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 bg-linear-to-t from-surface-pure via-surface-pure/95 to-surface-pure/0 px-3 pt-6 pb-[calc(0.625rem+env(safe-area-inset-bottom))]">
      <section
        aria-label="Listen to your story"
        className="pointer-events-auto mx-auto flex max-w-xl flex-col gap-3 rounded-lg border border-container-blue-soft bg-surface-pure p-3.5 shadow-layer-2"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex min-w-0 flex-1 gap-[3px]" aria-hidden>
            {clips.map(({ id, kind, length }, i) => (
              <div key={id} className="h-1.5 min-w-0.5 overflow-hidden rounded-full bg-border-subtle" style={{ flex: `${Math.max(length, 1)} 1 0` }}>
                {i < step || phase === 'ended' ? (
                  <Bar kind={kind} fraction={1} />
                ) : (
                  i === step && <LiveBar kind={kind} subscribe={subscribeProgress} getProgress={getProgress} />
                )}
              </div>
            ))}
          </div>
          <span className="shrink-0 text-label-md text-text-muted tabular-nums">
            {step + 1} of {clips.length}
          </span>
        </div>

        <div role="status" className="flex items-center gap-3">
          <span
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-full',
              clip.kind === 'scene' ? 'bg-container-blue-subtle text-primary' : 'bg-text-headline text-on-primary',
            )}
          >
            {phase === 'loading' ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <PersonIcon className="size-5" aria-hidden />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-body-md font-semibold text-text-headline">{title}</p>
            <p className="text-bilingual-subtext text-text-muted">{detail}</p>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <button
            type="button"
            aria-pressed={slow}
            aria-label="Slower narration"
            onClick={() => onSpeedChange(slow ? 1 : 0.75)}
            className="h-11 w-16 cursor-pointer rounded-full border border-container-blue-soft bg-container-blue-subtle text-label-md font-bold text-primary tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-primary-container/30 active:scale-95"
          >
            {slow ? '0.75×' : '1×'}
          </button>
          <div className="flex items-center gap-2.5">
            <SkipButton label="Previous message" icon={SkipBack} onClick={onPrevious} />
            <button
              ref={toggleRef}
              type="button"
              aria-label={toggleLabel}
              title={toggleLabel}
              onClick={onToggle}
              className="flex size-14 cursor-pointer items-center justify-center rounded-full bg-primary-container text-on-primary transition-transform outline-none hover:bg-primary focus-visible:ring-3 focus-visible:ring-primary-container/30 active:scale-95"
            >
              <ToggleIcon className={cn('size-6', (phase === 'paused' || phase === 'playing' || phase === 'loading') && 'fill-current')} aria-hidden />
            </button>
            <SkipButton label="Next message" icon={SkipForward} onClick={onNext} disabled={phase === 'ended'} />
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-11 w-16 cursor-pointer rounded border border-border-subtle bg-surface-pure text-bilingual-subtext font-semibold text-text-body outline-none hover:bg-surface-muted focus-visible:ring-3 focus-visible:ring-primary-container/30 active:scale-95"
          >
            Close
          </button>
        </div>
      </section>
    </div>
  )
}

function describe({ clips, step, phase }: StoryAudioView) {
  const { kind, title } = clips[step]
  if (phase === 'ended') return { title: 'That was your story', detail: 'Play it again, or close' }
  if (phase === 'failed') return { title: "Couldn't load the audio", detail: 'Check your connection and try again' }
  if (phase === 'loading') return { title: kind === 'scene' ? 'Getting the scene ready…' : 'Getting your reply ready…', detail: "It plays as soon as it's ready" }
  return { title, detail: kind === 'scene' ? 'Narrator and characters' : 'Read in a separate voice' }
}

function SkipButton({ label, icon: Icon, onClick, disabled }: { label: string; icon: typeof SkipBack; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="flex size-11 cursor-pointer items-center justify-center rounded-full text-text-body outline-none hover:bg-surface-muted focus-visible:ring-3 focus-visible:ring-primary-container/30 active:scale-95 disabled:cursor-default disabled:opacity-40"
    >
      <Icon className="size-5" aria-hidden />
    </button>
  )
}

function Bar({ kind, fraction }: { kind: 'scene' | 'reply'; fraction: number }) {
  return <div className={cn('h-full', kind === 'scene' ? 'bg-primary-container' : 'bg-text-headline')} style={{ width: `${fraction * 100}%` }} />
}

/** The bar of the message being played: the only part that renders as the audio goes on. */
function LiveBar({ kind, subscribe, getProgress }: { kind: 'scene' | 'reply'; subscribe: StoryAudioDockProps['subscribeProgress']; getProgress: () => number }) {
  return <Bar kind={kind} fraction={useSyncExternalStore(subscribe, getProgress)} />
}
