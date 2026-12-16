import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '@/lib/api'
import { fetchNarration } from './api'

export type NarrationPhase = 'idle' | 'loading' | 'playing' | 'paused'
export type NarrationSpeed = 1 | 0.75

/** What one scene's listen button shows. */
export type Narration = {
  phase: NarrationPhase
  error?: string
  speed: NarrationSpeed
}

/** How often to ask again while the backend is still making the audio. */
export const POLL_INTERVAL_MS = 2000
/** Making a scene's audio takes about 20 seconds; give up after a minute. */
export const MAX_POLLS = 30

/**
 * 20 ms of silence, as a WAV. Playing it during the tap lets Safari play the real
 * audio later, after the link has been fetched, which no longer counts as part of
 * the tap. It must hold samples: Safari can't decode a WAV without any, so it
 * would fail instead of playing.
 */
const SILENCE = silentWav(8000, 160)

function silentWav(sampleRate: number, samples: number) {
  const bytes = new Uint8Array(44 + samples * 2)
  const view = new DataView(bytes.buffer)
  const text = (offset: number, value: string) => [...value].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  view.setUint32(4, 36 + samples * 2, true)
  text(8, 'WAVEfmt ')
  view.setUint32(16, 16, true) // format chunk size
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 1, true) // mono
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true) // bytes per second
  view.setUint16(32, 2, true) // bytes per sample
  view.setUint16(34, 16, true) // bits per sample
  text(36, 'data')
  view.setUint32(40, samples * 2, true)
  return `data:audio/wav;base64,${btoa(String.fromCharCode(...bytes))}`
}

/** A link is used until shortly before it expires; after that a new one is asked for. */
const LINK_MARGIN_MS = 60_000

const MESSAGES = {
  unavailable: "The narration isn't available for this scene.",
  slow: 'The narration is taking longer than usual. Try again in a moment.',
  failed: "Couldn't load the narration. Try again.",
  playback: "Couldn't play the narration. Try again.",
}

type State = { activeId?: string; phase: NarrationPhase; errors: Record<string, string>; speed: NarrationSpeed }

class Unavailable extends Error {}
class TooSlow extends Error {}

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        reject(signal.reason)
      },
      { once: true },
    )
  })
}

function errorMessage(error: unknown) {
  if (error instanceof Unavailable || (error instanceof ApiError && error.status === 404)) return MESSAGES.unavailable
  if (error instanceof TooSlow) return MESSAGES.slow
  return MESSAGES.failed
}

/**
 * Listening to scenes. One audio element is shared, so only one scene plays at a
 * time. The backend starts making each scene's audio when the scene is written, so
 * it is usually ready; while it is still `pending`, this asks again every two
 * seconds. Playback stops when a new turn arrives or the page closes.
 */
export function useNarration(sessionId: string | undefined, turnCount: number) {
  // Slower by default, so learners can follow along; the speed pill switches to 1×.
  const [state, setState] = useState<State>({ phase: 'idle', errors: {}, speed: 0.75 })
  // The latest state, for the audio element's event listeners.
  const stateRef = useRef(state)
  useEffect(() => {
    stateRef.current = state
  }, [state])
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const links = useRef(new Map<string, { url: string; expiresAt: number }>())
  const request = useRef<AbortController | null>(null)
  // The link and message of the scene being played, so events from the silent clip are ignored.
  const playingUrl = useRef<string | null>(null)
  const playingId = useRef<string | null>(null)

  const setError = (messageId: string, error: string) =>
    setState((current) => ({ ...current, activeId: undefined, phase: 'idle', errors: { ...current.errors, [messageId]: error } }))

  const audio = useCallback(() => {
    if (audioRef.current) return audioRef.current
    const element = new Audio()
    element.preload = 'auto'
    // Whether an event is about the scene's audio. The silent clip's events can
    // arrive after the scene's link has been set, especially on phones.
    const fromScene = () => playingUrl.current !== null && !element.currentSrc.startsWith('data:')
    element.addEventListener('ended', () => {
      if (!fromScene()) return
      playingUrl.current = null
      playingId.current = null
      setState((current) => ({ ...current, activeId: undefined, phase: 'idle' }))
    })
    element.addEventListener('pause', () => {
      if (fromScene() && !element.ended) setState((current) => (current.phase === 'playing' ? { ...current, phase: 'paused' } : current))
    })
    element.addEventListener('playing', () => {
      // The scene is audibly playing, so the button says so, whatever happened before.
      const messageId = playingId.current
      if (!fromScene() || !messageId) return
      setState((current) => {
        const { [messageId]: _cleared, ...errors } = current.errors
        return { ...current, activeId: messageId, phase: 'playing', errors }
      })
    })
    element.addEventListener('error', () => {
      const messageId = playingId.current
      if (!fromScene() || !messageId) return
      // Most likely the link expired: forget it, so the next try fetches a new one.
      links.current.delete(messageId)
      playingUrl.current = null
      playingId.current = null
      setError(messageId, MESSAGES.playback)
    })
    audioRef.current = element
    return element
  }, [])

  /** Silence the audio and cancel any fetch, without touching state. */
  const silence = useCallback(() => {
    request.current?.abort()
    request.current = null
    playingUrl.current = null
    playingId.current = null
    audioRef.current?.pause()
  }, [])

  const stop = useCallback(() => {
    silence()
    setState((current) => (current.activeId ? { ...current, activeId: undefined, phase: 'idle' } : current))
  }, [silence])

  // A new turn moves the story on: stop the scene that was playing.
  const [seenTurnCount, setSeenTurnCount] = useState(turnCount)
  if (turnCount !== seenTurnCount) {
    setSeenTurnCount(turnCount)
    if (state.activeId) setState({ ...state, activeId: undefined, phase: 'idle' })
  }
  useEffect(() => {
    silence()
  }, [turnCount, silence])

  useEffect(
    () => () => {
      request.current?.abort()
      const element = audioRef.current
      if (element) {
        element.pause()
        element.removeAttribute('src')
      }
    },
    [],
  )

  async function link(messageId: string, signal: AbortSignal) {
    const cached = links.current.get(messageId)
    if (cached && cached.expiresAt - LINK_MARGIN_MS > Date.now()) return cached.url
    if (!sessionId) throw new Unavailable()
    for (let poll = 0; poll < MAX_POLLS; poll++) {
      if (poll > 0) await wait(POLL_INTERVAL_MS, signal)
      const response = await fetchNarration(sessionId, messageId, signal)
      if (response.status === 'unavailable') throw new Unavailable()
      if (response.status === 'ready' && response.audio_url) {
        const expiresAt = response.expires_at ? Date.parse(response.expires_at) : Date.now() + 10 * 60_000
        links.current.set(messageId, { url: response.audio_url, expiresAt })
        return response.audio_url
      }
    }
    throw new TooSlow()
  }

  async function play(element: HTMLAudioElement, url: string, messageId: string) {
    playingUrl.current = url
    playingId.current = messageId
    element.src = url
    // Read through the ref: the speed may have changed while the link was fetched.
    element.defaultPlaybackRate = stateRef.current.speed
    element.playbackRate = stateRef.current.speed
    try {
      await element.play()
      setState((current) => (current.activeId === messageId ? { ...current, phase: 'playing' } : current))
    } catch {
      // The browser refused to start without a tap: the next tap plays it.
      setState((current) => (current.activeId === messageId ? { ...current, phase: 'paused' } : current))
    }
  }

  /** Play, pause or resume a scene's narration. Must be called from the tap itself. */
  function toggle(messageId: string) {
    const current = state
    const element = audio()

    if (current.activeId === messageId) {
      if (current.phase === 'playing') {
        element.pause()
        setState((s) => ({ ...s, phase: 'paused' }))
      } else if (current.phase === 'paused') {
        setState((s) => ({ ...s, phase: 'playing' }))
        element.play().catch(() => setState((s) => ({ ...s, phase: 'paused' })))
      } else {
        stop()
      }
      return
    }

    stop()
    setState((s) => {
      const { [messageId]: _cleared, ...errors } = s.errors
      return { ...s, activeId: messageId, phase: 'loading', errors }
    })

    const cached = links.current.get(messageId)
    if (cached && cached.expiresAt - LINK_MARGIN_MS > Date.now()) {
      void play(element, cached.url, messageId)
      return
    }

    // Start playing something within the tap, so the real audio may play once it's fetched.
    element.src = SILENCE
    element.play().catch(() => {})

    const controller = new AbortController()
    request.current = controller
    link(messageId, controller.signal)
      .then((url) => {
        if (controller.signal.aborted) return
        request.current = null
        return play(element, url, messageId)
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        request.current = null
        setError(messageId, errorMessage(error))
      })
  }

  function setSpeed(speed: NarrationSpeed) {
    setState((s) => ({ ...s, speed }))
    const element = audioRef.current
    if (element) {
      element.defaultPlaybackRate = speed
      element.playbackRate = speed
    }
  }

  return {
    /** The listen button's state for one scene. */
    of: (messageId: string): Narration => ({
      phase: state.activeId === messageId ? state.phase : 'idle',
      error: state.errors[messageId],
      speed: state.speed,
    }),
    toggle,
    setSpeed,
    stop,
  }
}
