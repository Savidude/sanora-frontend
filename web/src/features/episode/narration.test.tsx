import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fetchAuthSession, getCurrentUser } from 'aws-amplify/auth'
import type { MockInstance } from 'vitest'
import { renderApp } from '@/test/app'
import {
  continueMistakeResponse,
  historyResponse,
  initializeResponse,
  mockStoryApi,
  narrationResponse,
  narrationUrl,
} from '@/test/episode-api'
import type { DailyHistoryResponse } from './types'
import { POLL_INTERVAL_MS } from './use-narration'

vi.mock('aws-amplify/auth', () => ({
  fetchAuthSession: vi.fn(),
  getCurrentUser: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
}))
vi.mock('aws-amplify/auth/cognito', () => ({
  cognitoUserPoolsTokenProvider: { setKeyValueStorage: vi.fn() },
}))

const SCENE_1 = 'scene-one-message'
const SCENE_2 = 'scene-two-message'

let fetchMock: ReturnType<typeof mockStoryApi>
let play: MockInstance<HTMLMediaElement['play']>
let pause: MockInstance<HTMLMediaElement['pause']>

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 24, 12))
  vi.mocked(getCurrentUser).mockResolvedValue({ username: 'learner', userId: 'u1', signInDetails: { loginId: 'learner@example.com' } })
  vi.mocked(fetchAuthSession).mockResolvedValue({ tokens: { idToken: { toString: () => 'id-token' } } } as never)
  fetchMock = mock()
  play = vi.spyOn(HTMLMediaElement.prototype, 'play')
  pause = vi.spyOn(HTMLMediaElement.prototype, 'pause')
  localStorage.clear()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

/** The story API with tutor messages that carry IDs, so their scenes can be listened to. */
function mock(options: Parameters<typeof mockStoryApi>[1] = {}) {
  return mockStoryApi('2026-11-24', {
    initialize: () => Response.json({ ...initializeResponse, message_id: SCENE_1 }),
    advance: () => Response.json({ ...continueMistakeResponse, message_id: SCENE_2 }),
    ...options,
  })
}

function remock(options: Parameters<typeof mockStoryApi>[1]) {
  fetchMock.mockRestore()
  fetchMock = mock(options)
}

const audioCalls = () => fetchMock.mock.calls.filter(([url]) => String(url).includes('/chat/audio?'))
const scene = (number: number) => screen.getByRole('article', { name: `Scene ${number}` })
const listen = (number: number) => within(scene(number)).getByRole('button', { name: /Listen to scene|Pause narration|Loading narration/ })
/** The `src` of the audio element on the latest `play()` call. */
const playedSrc = () => (play.mock.contexts.at(-1) as HTMLMediaElement | undefined)?.getAttribute('src')

async function openStory() {
  renderApp('/story/2026-11-24')
  await screen.findByRole('article', { name: 'Scene 1' })
}

describe('Listening to a scene', () => {
  it('has no listen button for a scene without a message ID', async () => {
    remock({ initialize: () => Response.json(initializeResponse) })
    await openStory()

    expect(within(scene(1)).queryByRole('button', { name: 'Listen to scene' })).not.toBeInTheDocument()
  })

  it('plays the scene, then pauses and resumes it without asking again', async () => {
    const user = userEvent.setup()
    await openStory()

    await user.click(listen(1))
    expect(await within(scene(1)).findByRole('button', { name: 'Pause narration' })).toBeInTheDocument()
    const [url] = audioCalls()[0]
    expect(new URL(String(url)).searchParams.get('session_id')).toBe(initializeResponse.session_id)
    expect(new URL(String(url)).searchParams.get('message_id')).toBe(SCENE_1)
    expect(playedSrc()).toBe(narrationUrl(SCENE_1))

    await user.click(listen(1))
    expect(pause).toHaveBeenCalled()
    expect(within(scene(1)).getByRole('button', { name: 'Listen to scene' })).toBeInTheDocument()

    await user.click(listen(1))
    expect(await within(scene(1)).findByRole('button', { name: 'Pause narration' })).toBeInTheDocument()
    expect(audioCalls()).toHaveLength(1)
  })

  it('waits while the audio is still being made', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 10, 24, 12))
    let calls = 0
    remock({ audio: (query) => Response.json(narrationResponse(query.get('message_id') ?? '', ++calls === 1 ? 'pending' : 'ready')) })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    await openStory()

    await user.click(listen(1))
    expect(await within(scene(1)).findByRole('button', { name: 'Loading narration' })).toBeInTheDocument()

    await act(() => vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS))
    expect(await within(scene(1)).findByRole('button', { name: 'Pause narration' })).toBeInTheDocument()
    expect(audioCalls()).toHaveLength(2)
    expect(playedSrc()).toBe(narrationUrl(SCENE_1))
  })

  it('keeps loading when the silent clip that unlocks audio ends first', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 10, 24, 12))
    let calls = 0
    remock({ audio: (query) => Response.json(narrationResponse(query.get('message_id') ?? '', ++calls === 1 ? 'pending' : 'ready')) })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    await openStory()

    await user.click(listen(1))
    await within(scene(1)).findByRole('button', { name: 'Loading narration' })
    // Browsers end the empty clip played within the tap right away.
    act(() => {
      ;(play.mock.contexts.at(-1) as HTMLMediaElement).dispatchEvent(new Event('ended'))
    })
    expect(within(scene(1)).getByRole('button', { name: 'Loading narration' })).toBeInTheDocument()

    await act(() => vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS))
    expect(await within(scene(1)).findByRole('button', { name: 'Pause narration' })).toBeInTheDocument()
  })

  it('unlocks audio with a silent clip that has samples, which Safari can decode', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 10, 24, 12))
    remock({ audio: (query) => Response.json(narrationResponse(query.get('message_id') ?? '', 'pending')) })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    await openStory()

    await user.click(listen(1))
    const src = playedSrc() ?? ''
    expect(src).toMatch(/^data:audio\/wav;base64,/)
    const wav = atob(src.split(',')[1])
    expect(wav.slice(36, 40)).toBe('data')
    const dataBytes = new DataView(Uint8Array.from(wav, (c) => c.charCodeAt(0)).buffer).getUint32(40, true)
    expect(dataBytes).toBeGreaterThan(0)
    expect(wav.length).toBe(44 + dataBytes)
  })

  it("ignores the silent clip's error when it arrives after the scene's audio has started", async () => {
    const user = userEvent.setup()
    await openStory()

    await user.click(listen(1))
    await within(scene(1)).findByRole('button', { name: 'Pause narration' })
    const audio = play.mock.contexts.at(-1) as HTMLMediaElement
    // The browser still reports the silent clip as the source the error belongs to.
    Object.defineProperty(audio, 'currentSrc', { value: 'data:audio/wav;base64,UklGRg==', configurable: true })
    act(() => {
      audio.dispatchEvent(new Event('error'))
    })

    expect(within(scene(1)).getByRole('button', { name: 'Pause narration' })).toBeInTheDocument()
    expect(within(scene(1)).queryByRole('status')).not.toBeInTheDocument()
  })

  it('shows the scene as playing once its audio starts, even after the browser first refused', async () => {
    const user = userEvent.setup()
    await openStory()
    // The silent clip plays; the scene's audio is refused at first.
    play.mockImplementation(function (this: HTMLMediaElement) {
      return this.getAttribute('src')?.startsWith('data:') ? Promise.resolve() : Promise.reject(new DOMException('', 'NotAllowedError'))
    })

    await user.click(listen(1))
    await waitFor(() => expect(playedSrc()).toBe(narrationUrl(SCENE_1)))
    expect(await within(scene(1)).findByRole('button', { name: 'Listen to scene' })).toBeInTheDocument()

    act(() => {
      ;(play.mock.contexts.at(-1) as HTMLMediaElement).dispatchEvent(new Event('playing'))
    })
    expect(within(scene(1)).getByRole('button', { name: 'Pause narration' })).toBeInTheDocument()
  })

  it('says so when the narration is unavailable', async () => {
    const user = userEvent.setup()
    remock({ audio: (query) => Response.json(narrationResponse(query.get('message_id') ?? '', 'unavailable')) })
    await openStory()

    await user.click(listen(1))

    expect(await within(scene(1)).findByRole('status')).toHaveTextContent("The narration isn't available for this scene.")
    expect(within(scene(1)).getByRole('button', { name: 'Listen to scene' })).toBeInTheDocument()
  })

  it('plays at 0.75× by default, and at normal speed with the speed toggle', async () => {
    const user = userEvent.setup()
    await openStory()

    await user.click(listen(1))
    await within(scene(1)).findByRole('button', { name: 'Pause narration' })
    const audio = play.mock.contexts.at(-1) as HTMLMediaElement
    const slower = () => within(scene(1)).getByRole('button', { name: 'Slower narration' })
    expect(audio.playbackRate).toBe(0.75)
    expect(slower()).toHaveAttribute('aria-pressed', 'true')
    expect(slower()).toHaveTextContent('0.75×')

    await user.click(slower())
    expect(audio.playbackRate).toBe(1)
    expect(slower()).toHaveAttribute('aria-pressed', 'false')
    expect(slower()).toHaveTextContent('1×')
  })

  it('plays one scene at a time', async () => {
    const user = userEvent.setup()
    const history: DailyHistoryResponse = {
      ...historyResponse,
      messages: historyResponse.messages.map((entry, i) => (entry.role === 'tutor' ? { ...entry, message_id: i === 0 ? SCENE_1 : SCENE_2 } : entry)),
    }
    remock({ history: () => Response.json(history) })
    renderApp(`/story/2026-11-24?session=${historyResponse.session_id}`)
    await screen.findByRole('article', { name: 'Scene 2' })

    await user.click(listen(1))
    await within(scene(1)).findByRole('button', { name: 'Pause narration' })
    await user.click(listen(2))

    expect(await within(scene(2)).findByRole('button', { name: 'Pause narration' })).toBeInTheDocument()
    expect(within(scene(1)).getByRole('button', { name: 'Listen to scene' })).toBeInTheDocument()
    expect(playedSrc()).toBe(narrationUrl(SCENE_2))
  })

  it('stops when the next scene arrives', async () => {
    const user = userEvent.setup()
    await openStory()
    await user.click(listen(1))
    await within(scene(1)).findByRole('button', { name: 'Pause narration' })
    pause.mockClear()

    await user.type(screen.getByRole('textbox', { name: 'Your reply in Finnish' }), 'Soudan lähemmäs saari')
    await user.click(screen.getByRole('button', { name: /Send/ }))
    await screen.findByRole('article', { name: 'Scene 2' })

    expect(pause).toHaveBeenCalled()
    expect(within(scene(1)).getByRole('button', { name: 'Listen to scene' })).toBeInTheDocument()
    expect(within(scene(2)).getByRole('button', { name: 'Listen to scene' })).toBeInTheDocument()
  })

  it('goes back to the listen button when the scene ends', async () => {
    const user = userEvent.setup()
    await openStory()
    await user.click(listen(1))
    await within(scene(1)).findByRole('button', { name: 'Pause narration' })

    act(() => {
      ;(play.mock.contexts.at(-1) as HTMLMediaElement).dispatchEvent(new Event('ended'))
    })

    expect(within(scene(1)).getByRole('button', { name: 'Listen to scene' })).toBeInTheDocument()
    expect(within(scene(1)).queryByRole('button', { name: 'Slower narration' })).not.toBeInTheDocument()
  })
})
