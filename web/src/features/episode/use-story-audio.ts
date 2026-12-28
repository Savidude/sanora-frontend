import { useRef, useState } from 'react'
import type { StoryClip } from './api'
import type { useNarration } from './use-narration'

/** What the story's player shows. */
export type StoryAudioView = {
  clips: StoryClip[]
  /** The place in `clips` of the message being played. */
  step: number
  phase: 'loading' | 'playing' | 'paused' | 'ended' | 'failed'
}

/** `on`: the message is loading or playing (or paused partway). `held`: paused before it could start. */
type Listening = { step: number; status: 'on' | 'held' | 'ended' | 'failed' }

/**
 * How many messages ahead to ask for. The backend only makes a reply's audio once it is
 * asked for, so this is also the time it has to make it.
 */
const PRELOAD = 2

/**
 * Listening to a finished story from start to end: every scene and reply in
 * order, each starting when the one before it ends. A message whose audio can't
 * be made is skipped. If the backend can't be reached, the player stops there
 * and offers to try again, so being offline doesn't skip through the story.
 */
export function useStoryAudio(clips: StoryClip[], narration: ReturnType<typeof useNarration>) {
  const [listening, setListening] = useState<Listening>()
  // Messages skipped since one was last heard. If that is all of them, there was nothing to hear.
  const skipped = useRef(0)

  const current = listening && clips[listening.step]

  function play(step: number, retried = false) {
    setListening({ step, status: 'on' })
    narration.start(clips[step].id, {
      onEnded: () => {
        skipped.current = 0
        goOn(step)
      },
      onFailed: (reason) => {
        if (reason === 'failed') setListening({ step, status: 'failed' })
        // The link may have expired: try once with a new one.
        else if (reason === 'playback' && !retried) play(step, true)
        else {
          skipped.current++
          goOn(step)
        }
      },
    })
    clips.slice(step + 1, step + 1 + PRELOAD).forEach(({ id }) => narration.preload(id))
  }

  function goOn(step: number) {
    if (step + 1 < clips.length) play(step + 1)
    else setListening({ step, status: skipped.current >= clips.length ? 'failed' : 'ended' })
  }

  /** Go to a message because the learner asked to. */
  function jump(step: number) {
    skipped.current = 0
    play(step)
  }

  function toggle() {
    if (!listening || !current) return
    const { step, status } = listening
    if (status === 'ended') return jump(0)
    if (status === 'failed') return jump(skipped.current >= clips.length ? 0 : step)
    if (status === 'held') return jump(step)
    const { phase } = narration.of(current.id)
    if (phase === 'playing' || phase === 'paused') return narration.toggle(current.id)
    narration.stop()
    setListening({ step, status: 'held' })
  }

  function next() {
    if (!listening) return
    if (listening.step + 1 < clips.length) return jump(listening.step + 1)
    narration.stop()
    setListening({ step: listening.step, status: 'ended' })
  }

  function view(): StoryAudioView | undefined {
    if (!listening || !current) return undefined
    const { step, status } = listening
    if (status === 'held') return { clips, step, phase: 'paused' }
    if (status !== 'on') return { clips, step, phase: status }
    const { phase } = narration.of(current.id)
    // Idle only for the moment between two messages.
    return { clips, step, phase: phase === 'idle' ? 'loading' : phase }
  }

  return {
    /** Missing while the story isn't being listened to. */
    view: view(),
    /** Start from the beginning. Must be called from the tap itself. */
    start: () => jump(0),
    toggle,
    next,
    previous: () => listening && jump(Math.max(0, listening.step - 1)),
    close: () => {
      narration.stop()
      setListening(undefined)
    },
  }
}
