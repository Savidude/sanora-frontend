import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '@/lib/api'
import { fetchNarration } from './api'
import type { NarrationResponse } from './types'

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

/**
 * Follows one message's audio when it is part of a longer listen (the whole
 * story). Failures go here instead of being shown on the message's card.
 */
export type NarrationFollower = {
  onEnded: () => void
  /**
   * `unavailable`: there is no audio to wait for. `playback`: it broke off, so its link
   * may have expired. `failed`: the backend couldn't be asked, most likely offline.
   */
  onFailed: (reason: 'unavailable' | 'playback' | 'failed') => void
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

const isUnavailable = (error: unknown) => error instanceof Unavailable || (error instanceof ApiError && error.status === 404)

function errorMessage(error: unknown) {
  if (isUnavailable(error)) return MESSAGES.unavailable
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
  const preloading = useRef(new Set<string>())
  const request = useRef<AbortController | null>(null)
  // The link and message of the scene being played, so events from the silent clip are ignored.
  const playingUrl = useRef<string | null>(null)
  const playingId = useRef<string | null>(null)
  const follower = useRef<NarrationFollower | null>(null)
  // Counts what was started or stopped, so a `play()` that settles late is ignored.
  const run = useRef(0)

  // How far the audio has got, 0–1. Not state: it changes several times a second.
  const progress = useRef(0)
  const progressListeners = useRef(new Set<() => void>())
  const setProgress = useCallback((value: number) => {
    progress.current = value
    progressListeners.current.forEach((listener) => listener())
  }, [])
  const subscribeProgress = useCallback((listener: () => void) => {
    progressListeners.current.add(listener)
    return () => void progressListeners.current.delete(listener)
  }, [])
  const getProgress = useCallback(() => progress.current, [])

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
      run.current++
      setState((current) => ({ ...current, activeId: undefined, phase: 'idle' }))
      const following = follower.current
      follower.current = null
      following?.onEnded()
    })
    element.addEventListener('timeupdate', () => {
      if (fromScene() && element.duration > 0 && Number.isFinite(element.duration)) setProgress(element.currentTime / element.duration)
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
      run.current++
      const following = follower.current
      follower.current = null
      if (following) {
        setState((current) => ({ ...current, activeId: undefined, phase: 'idle' }))
        following.onFailed('playback')
      } else setError(messageId, MESSAGES.playback)
    })
    audioRef.current = element
    return element
  }, [setProgress])

  /** Silence the audio and cancel any fetch, without touching state. */
  const silence = useCallback(() => {
    request.current?.abort()
    request.current = null
    playingUrl.current = null
    playingId.current = null
    follower.current = null
    run.current++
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
    const cached = cachedLink(messageId)
    if (cached) return cached
    if (!sessionId) throw new Unavailable()
    for (let poll = 0; poll < MAX_POLLS; poll++) {
      if (poll > 0) await wait(POLL_INTERVAL_MS, signal)
      const response = await fetchNarration(sessionId, messageId, signal)
      if (response.status === 'unavailable') throw new Unavailable()
      const url = remember(messageId, response)
      if (url) return url
    }
    throw new TooSlow()
  }

  /** Keeps the link of a message that is ready, and returns it. */
  function remember(messageId: string, response: NarrationResponse) {
    if (response.status !== 'ready' || !response.audio_url) return undefined
    const expiresAt = response.expires_at ? Date.parse(response.expires_at) : Date.now() + 10 * 60_000
    links.current.set(messageId, { url: response.audio_url, expiresAt })
    return response.audio_url
  }

  async function play(element: HTMLAudioElement, url: string, messageId: string) {
    const started = ++run.current
    playingUrl.current = url
    playingId.current = messageId
    element.src = url
    // Read through the ref: the speed may have changed while the link was fetched.
    element.defaultPlaybackRate = stateRef.current.speed
    element.playbackRate = stateRef.current.speed
    try {
      await element.play()
      if (run.current === started) setState((current) => (current.activeId === messageId ? { ...current, phase: 'playing' } : current))
    } catch {
      // The browser refused to start without a tap: the next tap plays it.
      if (run.current === started) setState((current) => (current.activeId === messageId ? { ...current, phase: 'paused' } : current))
    }
  }

  /** Whether a link is at hand, so the audio can start straight away. */
  function cachedLink(messageId: string) {
    const cached = links.current.get(messageId)
    return cached && cached.expiresAt - LINK_MARGIN_MS > Date.now() ? cached.url : undefined
  }

  /** Play, pause or resume a scene's narration. Must be called from the tap itself. */
  function toggle(messageId: string) {
    const current = state

    if (current.activeId === messageId) {
      const element = audio()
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
    start(messageId)
  }

  /**
   * Play a message from its beginning, instead of whatever was playing. Must be
   * called from a tap, or after something this hook played within one has ended.
   */
  function start(messageId: string, following?: NarrationFollower) {
    const element = audio()
    stop()
    follower.current = following ?? null
    setProgress(0)
    setState((s) => {
      const { [messageId]: _cleared, ...errors } = s.errors
      return { ...s, activeId: messageId, phase: 'loading', errors }
    })

    const cached = cachedLink(messageId)
    if (cached) {
      void play(element, cached, messageId)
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
        if (!following) return setError(messageId, errorMessage(error))
        stop()
        following.onFailed(isUnavailable(error) || error instanceof TooSlow ? 'unavailable' : 'failed')
      })
  }

  /** Get a message's link ready, so it starts without a gap. Failures show up when it is played. */
  function preload(messageId: string) {
    if (!sessionId || cachedLink(messageId) || preloading.current.has(messageId)) return
    preloading.current.add(messageId)
    fetchNarration(sessionId, messageId)
      .then((response) => remember(messageId, response))
      .catch(() => {})
      .finally(() => preloading.current.delete(messageId))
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
    speed: state.speed,
    toggle,
    start,
    preload,
    setSpeed,
    stop,
    subscribeProgress,
    getProgress,
  }
}
