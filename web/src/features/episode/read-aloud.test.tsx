import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fetchAuthSession, getCurrentUser } from 'aws-amplify/auth'
import { renderApp } from '@/test/app'
import { initializeResponse, mockStoryApi } from '@/test/episode-api'
import { NUDGE_MS, STALL_MS, TOAST_MS } from './read-aloud/use-read-aloud'

vi.mock('aws-amplify/auth', () => ({
  fetchAuthSession: vi.fn(),
  getCurrentUser: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
}))
vi.mock('aws-amplify/auth/cognito', () => ({
  cognitoUserPoolsTokenProvider: { setKeyValueStorage: vi.fn() },
}))

/** A scene of eleven words: eight to narrate, three in the question. */
const SCENE = 'Kahvila on täynnä ihmisiä. Tarjoilija tulee pöytäsi luo. Mitä haluat juoda?'

/** The browser's speech recogniser, which the test speaks to. */
class FakeRecognition {
  static instances: FakeRecognition[] = []
  lang = ''
  continuous = false
  interimResults = false
  maxAlternatives = 1
  onresult: ((event: unknown) => void) | null = null
  onerror: ((event: { error: string }) => void) | null = null
  onend: (() => void) | null = null
  /** The phrases heard in this run, as the recogniser sends them: all of them, every time. */
  results: { isFinal: boolean; length: number; [guess: number]: { transcript: string; confidence: number } }[] = []
  // Each run of the recogniser starts its phrases afresh.
  start = vi.fn(() => {
    this.results = []
  })
  stop = vi.fn()
  abort = vi.fn()
  /** As Chrome on Android can: each phrase replaces the last, at index 0. */
  numbersEveryPhraseZero = false
  constructor() {
    FakeRecognition.instances.push(this)
  }
  /**
   * What the learner says, as the recogniser hears it so far. Like Chrome, it
   * revises the phrase in progress (resending all of it) until the phrase is
   * final, after which what is heard starts a new phrase.
   */
  hear(transcript: string | string[], isFinal = false) {
    const last = this.results.at(-1)
    const index = this.numbersEveryPhraseZero ? 0 : last && !last.isFinal ? this.results.length - 1 : this.results.length
    // Several guesses at the phrase, the recogniser's most confident first.
    const guesses = typeof transcript === 'string' ? [transcript] : transcript
    this.results[index] = { ...guesses.map((text) => ({ transcript: text, confidence: 1 })), isFinal, length: guesses.length }
    act(() => this.onresult?.({ resultIndex: index, results: [...this.results] }))
  }
}
const recognition = () => FakeRecognition.instances.at(-1) as FakeRecognition

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 24, 12))
  vi.mocked(getCurrentUser).mockResolvedValue({ username: 'learner', userId: 'u1', signInDetails: { loginId: 'learner@example.com' } })
  vi.mocked(fetchAuthSession).mockResolvedValue({ tokens: { idToken: { toString: () => 'id-token' } } } as never)
  mockStoryApi('2026-11-24', { initialize: () => Response.json({ ...initializeResponse, message: SCENE, message_id: 'scene-one' }) })
  FakeRecognition.instances = []
  vi.stubGlobal('webkitSpeechRecognition', FakeRecognition)
  localStorage.clear()
  // The first-time explanations have been seen, unless a test is about them.
  localStorage.setItem('sanora.read-aloud.intro', '1')
  localStorage.setItem('sanora.read-aloud.tip', '1')
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const scene = () => screen.getByRole('article', { name: 'Scene 1' })
const micButton = () => within(scene()).getByRole('button', { name: /Read the scene aloud|Stop reading aloud/ })
const stateOf = (word: string) => within(scene()).getByText(word).getAttribute('data-read-state')
/** The dock's line naming the word listened for; the word is in its own (Finnish) element. */
const nextWord = (word: string) => screen.getByText((_, element) => element?.tagName === 'P' && element.textContent === `Next word: “${word}”`)
const replyBox = () => screen.queryByRole('textbox', { name: 'Your reply in Finnish' })

async function openStory() {
  renderApp('/story/2026-11-24')
  await screen.findByRole('article', { name: 'Scene 1' })
}

async function startReading() {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  await openStory()
  await user.click(micButton())
  return user
}

describe('Reading a scene aloud', () => {
  it('offers nothing where the browser cannot recognise speech', async () => {
    vi.unstubAllGlobals()
    await openStory()

    expect(within(scene()).queryByRole('button', { name: 'Read the scene aloud' })).not.toBeInTheDocument()
  })

  it('listens in Finnish, and shows what is being listened for', async () => {
    await startReading()

    const rec = recognition()
    expect(rec.start).toHaveBeenCalled()
    expect(rec.lang).toBe('fi-FI')
    expect(rec.continuous).toBe(true)
    expect(rec.interimResults).toBe(true)
    expect(rec.maxAlternatives).toBeGreaterThan(1)
    expect(within(scene()).getByText('Reading aloud')).toBeInTheDocument()
    expect(screen.getByText('Listening…')).toBeInTheDocument()
    expect(screen.getByText('Read the scene out loud')).toBeInTheDocument()
    expect(nextWord('kahvila')).toBeInTheDocument()
    expect(stateOf('Kahvila')).toBe('current')
    expect(replyBox()).not.toBeInTheDocument()
  })

  it('lights up the words as they are read', async () => {
    await startReading()

    recognition().hear('kahvila on')
    expect(stateOf('Kahvila')).toBe('read')
    expect(stateOf('on')).toBe('read')
    expect(stateOf('täynnä')).toBe('current')
    expect(stateOf('ihmisiä')).toBe('todo')
    expect(screen.getByRole('progressbar', { name: 'Words read' })).toHaveAttribute('aria-valuenow', '2')
    expect(screen.getByText('Heard “kahvila on”')).toBeInTheDocument()
  })

  it('reads the question too', async () => {
    await startReading()

    recognition().hear('kahvila on täynnä ihmisiä tarjoilija tulee pöytäsi luo mitä')
    expect(stateOf('Mitä')).toBe('read')
    expect(stateOf('haluat')).toBe('current')
  })

  it('ignores half-said tries until the word comes, and offers to skip a word it is stuck on', async () => {
    await startReading()
    const rec = recognition()
    rec.hear('kahvila on täynnä ihmisiä', true)
    expect(stateOf('Tarjoilija')).toBe('current')

    rec.hear('ta', true)
    expect(stateOf('Tarjoilija')).toBe('current')
    expect(screen.getByText('Not quite, try again')).toBeInTheDocument()
    expect(screen.getByText('Heard “ta…”')).toBeInTheDocument()

    rec.hear('tarjo', true)
    rec.hear('tarjoi', true)
    expect(screen.getByText('Take your time')).toBeInTheDocument()
    expect(stateOf('Tarjoilija')).toBe('stuck')

    // Saying it at last carries on.
    rec.hear('tarjoilija', true)
    expect(stateOf('Tarjoilija')).toBe('read')
    expect(stateOf('tulee')).toBe('current')
    expect(screen.queryByText('Take your time')).not.toBeInTheDocument()
  })

  it('counts each try once while the recogniser revises the phrase, and keeps the skip offer if it then hears fewer', async () => {
    await startReading()
    const rec = recognition()
    rec.hear('kahvila on täynnä ihmisiä', true)

    // One breath, sent again as the recogniser hears more of it.
    rec.hear('ta')
    rec.hear('ta tar')
    expect(screen.getByText('Heard “ta… tar…”')).toBeInTheDocument()
    expect(screen.queryByText('Take your time')).not.toBeInTheDocument()
    rec.hear('ta tar tarjo')
    expect(screen.getByText('Take your time')).toBeInTheDocument()

    // It thinks again and hears less: still stuck on the word.
    rec.hear('tarjo')
    expect(screen.getByText('Heard “tarjo…”')).toBeInTheDocument()
    expect(screen.getByText('Take your time')).toBeInTheDocument()
    expect(stateOf('Tarjoilija')).toBe('stuck')
  })

  it('does not take a near miss for the word because the recogniser sent the phrase again', async () => {
    await startReading()
    const rec = recognition()
    rec.hear('kahvila on täynnä ihmisiä', true)
    for (const attempt of ['ta', 'tarjo', 'tarjoi']) rec.hear(attempt, true)

    // Close to `tarjoilija`, but heard once, in a phrase still in progress.
    rec.hear('tarjoolija')
    rec.hear('tarjoolija')
    expect(stateOf('Tarjoilija')).toBe('stuck')

    // Once the recogniser settles on it, it counts.
    rec.hear('tarjoolija', true)
    expect(stateOf('Tarjoilija')).toBe('read')
  })

  it('does not count what was said before skipping against the next word', async () => {
    const user = await startReading()
    const rec = recognition()
    rec.hear('kahvila on täynnä ihmisiä', true)
    rec.hear('ta tarjo tarjoi tulee')
    // `tulee` came while the learner was still on `tarjoilija`, so it's not read yet.
    expect(stateOf('tulee')).toBe('todo')

    await user.click(screen.getByRole('button', { name: 'Skip word' }))
    expect(stateOf('tulee')).toBe('current')

    rec.hear('ta tarjo tarjoi tulee tu')
    expect(screen.getByText('Heard “tu…”')).toBeInTheDocument()
    rec.hear('ta tarjo tarjoi tulee tu tulee', true)
    expect(stateOf('tulee')).toBe('read')
  })

  it('keeps hearing when every phrase comes as the first, as on Android', async () => {
    await startReading()
    const rec = recognition()
    rec.numbersEveryPhraseZero = true
    rec.hear('kahvila on', true)
    rec.hear('täynnä')
    rec.hear('täynnä ihmisiä', true)
    rec.hear('tarjoilija', true)

    expect(stateOf('ihmisiä')).toBe('read')
    expect(stateOf('Tarjoilija')).toBe('read')
    expect(stateOf('tulee')).toBe('current')
  })

  it('reads the word being said even when the recogniser revises an earlier word of the phrase', async () => {
    await startReading()
    const rec = recognition()
    rec.hear('kahvila on täynnä ihmisiä')
    expect(stateOf('Tarjoilija')).toBe('current')

    // Revised, the phrase no longer reads as far from its start; the learner keeps saying the word.
    rec.hear('kahvila on tyhjä ihmisiä tarjoi tarjoi tarjoilija')
    expect(stateOf('Tarjoilija')).toBe('read')
    expect(stateOf('tulee')).toBe('current')
  })

  it('counts a phrase that is the same as the last one, when it was heard again', async () => {
    const user = await startReading()
    const rec = recognition()
    rec.numbersEveryPhraseZero = true
    rec.hear('kahvila on', true)
    // Close, not exact, so it only counts once final.
    rec.hear('ihmisia', true)
    expect(stateOf('täynnä')).toBe('current')
    await user.click(screen.getByRole('button', { name: 'Skip word' }))

    rec.hear('ihmisia')
    expect(stateOf('ihmisiä')).toBe('current')
    rec.hear('ihmisia', true)
    expect(stateOf('ihmisiä')).toBe('read')
  })

  it('shows what it heard even when it was no try at the word, so the microphone is seen to work', async () => {
    await startReading()
    const rec = recognition()
    rec.hear('kahvila on täynnä ihmisiä', true)
    for (const attempt of ['ta', 'tarjo']) rec.hear(attempt, true)
    expect(screen.getByText('Heard “ta… tarjo…”')).toBeInTheDocument()

    rec.hear('hyvää päivää', true)
    expect(screen.getByText('Heard “hyvää päivää”')).toBeInTheDocument()
    expect(screen.getByText('Not quite, try again')).toBeInTheDocument()
  })

  it('reads a word the recogniser heard as two', async () => {
    await startReading()
    recognition().hear('kahvila on täynnä ihmisiä tarjoilija tulee pöytä si luo', true)

    expect(stateOf('pöytäsi')).toBe('read')
    expect(stateOf('luo')).toBe('read')
  })

  it('uses a new recogniser when the old one will not start again', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 10, 24, 12))
    await startReading()
    const first = recognition()
    first.hear('kahvila on', true)
    first.start.mockImplementation(() => {
      throw new DOMException('recognition has already started', 'InvalidStateError')
    })

    act(() => first.onend?.())
    await act(() => vi.advanceTimersByTimeAsync(300))

    expect(FakeRecognition.instances).toHaveLength(2)
    const second = recognition()
    expect(second.start).toHaveBeenCalled()
    expect(second.lang).toBe('fi-FI')
    second.hear('täynnä', true)
    expect(stateOf('täynnä')).toBe('read')
    expect(screen.getByText('Listening…')).toBeInTheDocument()
  })

  it('replaces a recogniser that has gone quiet without ending', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 10, 24, 12))
    await startReading()
    recognition().hear('kahvila on', true)

    await act(() => vi.advanceTimersByTimeAsync(STALL_MS))

    expect(FakeRecognition.instances).toHaveLength(2)
    expect(FakeRecognition.instances[0].abort).toHaveBeenCalled()
    recognition().hear('täynnä', true)
    expect(stateOf('täynnä')).toBe('read')
  })

  it('starts the recogniser again when it keeps sending what it heard before, so the word being repeated is heard', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 10, 24, 12))
    await startReading()
    const rec = recognition()
    rec.stop.mockImplementation(() => rec.onend?.())

    // The learner says `täynnä` again and again; the recogniser only sends `kahvila on` again.
    rec.hear('kahvila on')
    // Resent more often than the wait for something new, it doesn't put that off.
    for (let i = 0; i < 4 && !rec.stop.mock.calls.length; i++) {
      await act(() => vi.advanceTimersByTimeAsync(NUDGE_MS / 2))
      if (!rec.stop.mock.calls.length) rec.hear('kahvila on')
    }
    expect(rec.stop).toHaveBeenCalled()
    await act(() => vi.advanceTimersByTimeAsync(300))
    expect(rec.start).toHaveBeenCalledTimes(2)

    rec.hear('täynnä')
    expect(stateOf('täynnä')).toBe('read')
    expect(screen.getByText('Listening…')).toBeInTheDocument()
  })

  it('replaces a recogniser that is stopped for hearing nothing new but does not end', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 10, 24, 12))
    await startReading()
    recognition().hear('kahvila on')

    await act(() => vi.advanceTimersByTimeAsync(NUDGE_MS + 2000))

    expect(FakeRecognition.instances).toHaveLength(2)
    recognition().hear('täynnä', true)
    expect(stateOf('täynnä')).toBe('read')
  })

  it('keeps up when the learner reads on past a word it did not catch', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 10, 24, 12))
    await startReading()
    const rec = recognition()

    // `täynnä` is misheard, but the learner reads straight on.
    rec.hear('kahvila on tänään ihmisiä tarjoilija')
    expect(stateOf('täynnä')).toBe('skipped')
    expect(stateOf('ihmisiä')).toBe('read')
    expect(stateOf('Tarjoilija')).toBe('read')
    expect(stateOf('tulee')).toBe('current')

    rec.hear('kahvila on tänään ihmisiä tarjoilija tulee pöytäsi luo mitä haluat juoda', true)
    expect(await screen.findByRole('status')).toHaveTextContent('You read 10 of 11 words · 1 skipped')
  })

  it('counts the word after all if a revised phrase has it', async () => {
    await startReading()
    const rec = recognition()
    rec.hear('kahvila on tänään ihmisiä tarjoilija')
    expect(stateOf('täynnä')).toBe('skipped')

    rec.hear('kahvila on täynnä ihmisiä tarjoilija', true)
    expect(stateOf('täynnä')).toBe('read')
    expect(stateOf('tulee')).toBe('current')
  })

  it('takes the guess that fits the scene when the first guess is English', async () => {
    await startReading()
    const rec = recognition()

    rec.hear(['coffee la on', 'kahvila on'], true)
    expect(stateOf('Kahvila')).toBe('read')
    expect(stateOf('on')).toBe('read')
    expect(screen.getByText('Heard “kahvila on”')).toBeInTheDocument()

    // Nothing fits: it shows the guess that was at least a try at the word.
    rec.hear(['tiny', 'täyn'], true)
    expect(stateOf('täynnä')).toBe('current')
    expect(screen.getByText('Heard “täyn…”')).toBeInTheDocument()
  })

  it('lets the learner skip a word before trying it', async () => {
    const user = await startReading()

    await user.click(screen.getByRole('button', { name: 'Skip word' }))

    expect(stateOf('Kahvila')).toBe('skipped')
    expect(stateOf('on')).toBe('current')
    expect(nextWord('on')).toBeInTheDocument()
  })

  it('lets the learner skip a word', async () => {
    const user = await startReading()
    const rec = recognition()
    rec.hear('kahvila on täynnä ihmisiä', true)
    for (const attempt of ['ta', 'tarjo', 'tarjoi']) rec.hear(attempt, true)

    await user.click(screen.getByRole('button', { name: 'Skip word' }))

    expect(stateOf('Tarjoilija')).toBe('skipped')
    expect(stateOf('tulee')).toBe('current')
  })

  it('says "Nicely read!" when the last word is read, then goes and brings back the reply box', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 10, 24, 12))
    await startReading()

    recognition().hear('kahvila on täynnä ihmisiä tarjoilija tulee pöytäsi luo mitä haluat juoda', true)

    expect(await screen.findByRole('status')).toHaveTextContent('Nicely read!')
    expect(screen.getByRole('status')).toHaveTextContent('You read 11 of 11 words')
    expect(recognition().abort).toHaveBeenCalled()
    expect(replyBox()).not.toBeInTheDocument()

    await act(() => vi.advanceTimersByTimeAsync(TOAST_MS))
    expect(screen.queryByText('Nicely read!')).not.toBeInTheDocument()
    expect(replyBox()).toBeInTheDocument()
    // The words stay lit.
    expect(stateOf('Kahvila')).toBe('read')
    expect(stateOf('juoda')).toBe('read')
  })

  it('stops when asked, keeps what was read, and carries on from there', async () => {
    const user = await startReading()
    recognition().hear('kahvila on', true)

    await user.click(screen.getByRole('button', { name: 'Stop' }))
    expect(replyBox()).toBeInTheDocument()
    expect(stateOf('on')).toBe('read')
    expect(stateOf('täynnä')).toBe('todo')

    await user.click(micButton())
    expect(stateOf('täynnä')).toBe('current')
    expect(screen.getByText('Heard “kahvila on”')).toBeInTheDocument()
  })

  it('keeps listening when the browser ends the recognition, and gives up after a few quiet restarts', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 10, 24, 12))
    await startReading()
    const rec = recognition()

    for (let i = 0; i < 3; i++) {
      act(() => rec.onend?.())
      await act(() => vi.advanceTimersByTimeAsync(300))
    }
    expect(rec.start).toHaveBeenCalledTimes(4)

    act(() => rec.onend?.())
    expect(await within(scene()).findByRole('status')).toHaveTextContent("Couldn't hear anything")
    expect(replyBox()).toBeInTheDocument()
  })

  it('explains when the microphone is blocked, and tries again on request', async () => {
    const user = await startReading()
    act(() => recognition().onerror?.({ error: 'not-allowed' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Microphone access is off')
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(FakeRecognition.instances).toHaveLength(2)
    expect(recognition().start).toHaveBeenCalled()
    expect(screen.getByText('Listening…')).toBeInTheDocument()
  })

  it('does not stop for a pause in the speech', async () => {
    await startReading()
    act(() => recognition().onerror?.({ error: 'no-speech' }))

    expect(screen.getByText('Listening…')).toBeInTheDocument()
  })

  it('keeps the listen button and the microphone from running together', async () => {
    await startReading()

    expect(within(scene()).getByRole('button', { name: 'Listen to scene' })).toBeDisabled()
  })
})

describe('The first time', () => {
  it('says what listening is for before asking for the microphone', async () => {
    localStorage.removeItem('sanora.read-aloud.intro')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    await openStory()

    await user.click(micButton())
    expect(await screen.findByText('Read this scene aloud')).toBeInTheDocument()
    expect(FakeRecognition.instances).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'Allow microphone' }))
    expect(recognition().start).toHaveBeenCalled()
    expect(localStorage.getItem('sanora.read-aloud.intro')).toBe('1')
  })

  it('starts nothing if the learner says not now, and asks again next time', async () => {
    localStorage.removeItem('sanora.read-aloud.intro')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    await openStory()

    await user.click(micButton())
    await user.click(await screen.findByRole('button', { name: 'Not now' }))

    expect(FakeRecognition.instances).toHaveLength(0)
    expect(localStorage.getItem('sanora.read-aloud.intro')).toBeNull()
  })

  it('points out the microphone until it has been tried', async () => {
    localStorage.removeItem('sanora.read-aloud.tip')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    await openStory()

    expect(screen.getByText('Try reading it aloud')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Got it' }))

    expect(screen.queryByText('Try reading it aloud')).not.toBeInTheDocument()
    expect(localStorage.getItem('sanora.read-aloud.tip')).toBe('1')
  })
})

describe('XP for reading aloud', () => {
  const award = (earned: number, scene_xp = earned) => ({
    earned,
    scene_xp,
    total: 100 + scene_xp,
    level: { number: 2, xp_into_level: 50 + scene_xp, xp_for_next_level: 100 },
    leveled_up: false,
  })
  const mockReadAloud = (readAloud: (body: unknown) => Response | Promise<Response>) => {
    const handler = vi.fn(readAloud)
    mockStoryApi('2026-11-24', {
      initialize: () => Response.json({ ...initializeResponse, message: SCENE, annotations: [], message_id: 'scene-one' }),
      readAloud: handler,
    })
    return handler
  }
  const wholeScene = 'kahvila on täynnä ihmisiä tarjoilija tulee pöytäsi luo mitä haluat juoda'

  it('sends the words read once the scene is finished, and shows what they earned', async () => {
    const readAloud = mockReadAloud(() => Response.json(award(2)))
    await startReading()
    recognition().hear('kahvila on täynnä')
    expect(readAloud).not.toHaveBeenCalled()

    recognition().hear(wholeScene, true)
    expect(screen.getByText('Nicely read!')).toBeInTheDocument()
    expect(await screen.findByText('+2 XP')).toBeInTheDocument()
    expect(readAloud.mock.calls).toEqual([[{ session_id: initializeResponse.session_id, message_id: 'scene-one', words_read: 11 }]])
  })

  it('leaves skipped words out, and shows only the improvement when the scene is read again', async () => {
    const awards = [award(1, 1), award(1, 2), award(0, 2)]
    const readAloud = mockReadAloud(() => Response.json(awards.shift()))
    const user = await startReading()
    await user.click(screen.getByRole('button', { name: 'Skip word' }))
    recognition().hear(wholeScene.replace('kahvila ', ''), true)
    expect(await screen.findByText('+1 XP')).toBeInTheDocument()
    expect(readAloud).toHaveBeenLastCalledWith(expect.objectContaining({ words_read: 10 }))

    await user.click(micButton())
    recognition().hear(wholeScene, true)
    expect(await screen.findByText('+1 XP')).toBeInTheDocument()
    expect(readAloud).toHaveBeenLastCalledWith(expect.objectContaining({ words_read: 11 }))

    await user.click(micButton())
    recognition().hear(wholeScene, true)
    await vi.waitFor(() => expect(readAloud).toHaveBeenCalledTimes(3))
    expect(screen.getByText('Nicely read!')).toBeInTheDocument()
    expect(screen.queryByText(/XP$/)).not.toBeInTheDocument()
  })

  it('tries once more after a failure, and shows XP whose first answer was lost', async () => {
    let calls = 0
    mockReadAloud(() => (++calls === 1 ? new Response('', { status: 503 }) : Response.json(award(0, 2))))
    await startReading()
    recognition().hear(wholeScene, true)

    expect(await screen.findByText('+2 XP')).toBeInTheDocument()
    expect(calls).toBe(2)
  })

  it('says nothing of a failure', async () => {
    const readAloud = mockReadAloud(() => new Response('', { status: 503 }))
    await startReading()
    recognition().hear(wholeScene, true)

    await vi.waitFor(() => expect(readAloud).toHaveBeenCalledTimes(2))
    expect(screen.getByText('Nicely read!')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('uses the toast over the reply box when the answer comes after the message has gone', async () => {
    let answer!: (response: Response) => void
    mockReadAloud(() => new Promise<Response>((resolve) => (answer = resolve)))
    await startReading()
    recognition().hear(wholeScene, true)
    await vi.waitFor(() => expect(replyBox()).toBeInTheDocument(), { timeout: TOAST_MS + 1000 })
    expect(screen.queryByText('Nicely read!')).not.toBeInTheDocument()

    answer(Response.json(award(2)))
    expect(await screen.findByText('+2 XP')).toBeInTheDocument()
  }, 10_000)
})
