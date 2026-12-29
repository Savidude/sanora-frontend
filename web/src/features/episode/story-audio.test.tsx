import { cleanup, act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fetchAuthSession, getCurrentUser } from 'aws-amplify/auth'
import type { MockInstance } from 'vitest'
import { renderApp } from '@/test/app'
import { annotatedResponse, mockStoryApi, narrationResponse, narrationUrl } from '@/test/episode-api'
import type { DailyHistoryResponse, TutorResponse, TutorResponseReview } from './types'

vi.mock('aws-amplify/auth', () => ({
  fetchAuthSession: vi.fn(),
  getCurrentUser: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
}))
vi.mock('aws-amplify/auth/cognito', () => ({
  cognitoUserPoolsTokenProvider: { setKeyValueStorage: vi.fn() },
}))

const SESSION = 'finished-session'
const IDS = ['scene-1', 'reply-1', 'scene-2', 'reply-2', 'ending']

const mistake: TutorResponseReview = {
  translation_en: null,
  feedback: 'Almost! Check the ending.',
  error_details: {
    user_mistake: 'Otan lappu.',
    corrections: [{ finnish: 'Otan lapun.', english: 'I take the note.' }],
    explanation: 'The object needs -n.',
  },
  corrected_message: 'Hei! Otan lapun.',
}
const correct: TutorResponseReview = { translation_en: 'I leave.', feedback: 'Great!', error_details: null, corrected_message: 'Lähden.' }

const { session_id: _session, ...scene } = annotatedResponse
const tutor = (id: string, response: Partial<TutorResponse>) =>
  ({ role: 'tutor', created_at: '2026-11-20T10:00:00Z', message_id: id, tutor_response: { ...scene, total_story_states: 2, ...response } }) as const
const learner = (id: string, message: string) => ({ role: 'user', created_at: '2026-11-20T10:01:00Z', message_id: id, message }) as const

/** Two scenes with replies, the first one corrected, and the ending. */
const finished: DailyHistoryResponse = {
  session_id: SESSION,
  messages: [
    tutor(IDS[0], {}),
    learner(IDS[1], 'Hei! Otan lappu.'),
    tutor(IDS[2], { current_story_state: 2, response_review: mistake }),
    learner(IDS[3], 'Lähden.'),
    tutor(IDS[4], { current_story_state: 2, story_complete: true, response_review: correct, message: 'Kävelet kotiin.', message_en: 'You walk home.', annotations: [] }),
  ],
  replay_until: '2026-11-27T10:00:00Z',
}

let fetchMock: ReturnType<typeof mockStoryApi>
let play: MockInstance<HTMLMediaElement['play']>

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 24, 12))
  vi.mocked(getCurrentUser).mockResolvedValue({ username: 'learner', userId: 'u1', signInDetails: { loginId: 'learner@example.com' } })
  vi.mocked(fetchAuthSession).mockResolvedValue({ tokens: { idToken: { toString: () => 'id-token' } } } as never)
  play = vi.spyOn(HTMLMediaElement.prototype, 'play')
  localStorage.clear()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

async function open(history: Partial<DailyHistoryResponse> = {}, options: Parameters<typeof mockStoryApi>[1] = {}) {
  fetchMock = mockStoryApi('2026-11-24', { history: () => Response.json({ ...finished, ...history }), ...options })
  renderApp(`/story/2026-11-20?session=${SESSION}`)
  await screen.findByRole('heading', { name: 'Story complete' })
  return userEvent.setup()
}

const listenButton = () => screen.queryByRole('button', { name: 'Listen to your story' })
const player = () => screen.getByRole('region', { name: 'Listen to your story' })
const press = (name: string) => within(player()).getByRole('button', { name })
const audio = () => play.mock.contexts.at(-1) as HTMLMediaElement
const src = () => audio().getAttribute('src')
const fire = (event: string) => act(() => void audio().dispatchEvent(new Event(event)))
const playing = (id: string) =>
  waitFor(() => {
    expect(src()).toBe(narrationUrl(id))
    expect(press('Pause')).toBeInTheDocument()
  })

async function startListening(user: ReturnType<typeof userEvent.setup>) {
  await user.click(listenButton()!)
  await playing(IDS[0])
}

describe('Listening to a finished story', () => {
  it('is offered until its end date', async () => {
    await open()
    expect(listenButton()).toBeInTheDocument()
    expect(screen.getByText(/Available until 27 November/)).toBeInTheDocument()
  })

  it.each([['the backend says it is not possible', null], ['the end date has passed', '2026-11-23T10:00:00Z']])('is not offered when %s', async (_, replay_until) => {
    await open({ replay_until })
    expect(listenButton()).not.toBeInTheDocument()
    expect(screen.getByText(/for 7 days after you start it/)).toBeInTheDocument()
  })

  it('is not mentioned when the backend does not know about it', async () => {
    await open({ replay_until: undefined })
    expect(listenButton()).not.toBeInTheDocument()
    expect(screen.queryByText(/for 7 days/)).not.toBeInTheDocument()
  })

  it('is offered as soon as the last reply ends the story', async () => {
    const { session_id: _, messages } = finished
    const user = userEvent.setup()
    mockStoryApi('2026-11-24', {
      history: () => Response.json({ session_id: SESSION, messages: messages.slice(0, 3), replay_until: null }),
      continue: () => Response.json({ session_id: SESSION, message_id: IDS[3], response_review: correct }),
      advance: () => Response.json({ ...(messages[4] as { tutor_response: TutorResponse }).tutor_response, session_id: SESSION, message_id: IDS[4], replay_until: '2026-11-27T10:00:00Z' }),
    })
    renderApp(`/story/2026-11-20?session=${SESSION}`)
    await user.type(await screen.findByRole('textbox', { name: 'Your reply in Finnish' }), 'Lähden.')
    await user.click(screen.getByRole('button', { name: /Send/ }))
    await screen.findByRole('heading', { name: 'Story complete' })

    await startListening(user)
    expect(within(player()).getByText('1 of 5')).toBeInTheDocument()
  })

  it('plays every message in order, then can start again', async () => {
    const user = await open()
    await startListening(user)
    expect(screen.queryByRole('heading', { name: 'Story complete' })).not.toBeInTheDocument()
    expect(within(player()).getByText('1 of 5')).toBeInTheDocument()

    for (const id of IDS.slice(1)) {
      fire('ended')
      await playing(id)
    }
    expect(within(player()).getByText('The end')).toBeInTheDocument()
    fire('ended')
    expect(within(player()).getByText('That was your story')).toBeInTheDocument()

    await user.click(press('Listen again'))
    await playing(IDS[0])
  })

  it('gets the next links ready, so there is no gap', async () => {
    const user = await open()
    await startListening(user)

    const asked = () => fetchMock.mock.calls.map(([url]) => String(url)).filter((url) => url.includes('/chat/audio?')).map((url) => new URL(url).searchParams.get('message_id'))
    await waitFor(() => expect(new Set(asked())).toEqual(new Set(IDS.slice(0, 3))))
    // Let the links arrive.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    fire('ended')
    expect(src()).toBe(narrationUrl(IDS[1]))
  })

  it('keeps the translations the learner opened, before, during and after', async () => {
    const user = await open()
    const first = () => screen.getByRole('article', { name: 'Scene 1' })
    await user.click(within(first()).getByRole('button', { name: /näkee/ }))
    await user.click(within(first()).getByRole('button', { name: 'English translation' }))
    const stillOpen = () => {
      expect(within(first()).getByRole('button', { name: /näkee/ })).toHaveAttribute('aria-expanded', 'true')
      expect(within(first()).getByText(/Arthur sits down and sees/)).toBeVisible()
    }

    await startListening(user)
    stillOpen()
    expect(within(first()).queryByRole('button', { name: 'Listen to scene' })).not.toBeInTheDocument()
    // Words can still be tapped.
    await user.click(within(first()).getByRole('button', { name: /tyhjän/ }))
    fire('ended')
    await playing(IDS[1])
    stillOpen()

    await user.click(press('Close'))
    stillOpen()
    expect(within(first()).getByRole('button', { name: /tyhjän/ })).toHaveAttribute('aria-expanded', 'true')
    expect(within(first()).getByRole('button', { name: 'Listen to scene' })).toBeInTheDocument()
    expect(listenButton()).toHaveFocus()
  })

  it('still has the opened words open when the learner comes back to the story', async () => {
    const word = (name: RegExp) => within(screen.getByRole('article', { name: 'Scene 1' })).getByRole('button', { name })
    let user = await open()
    await user.click(word(/näkee/))
    await user.click(word(/tyhjän/))
    await user.click(word(/tyhjän/))
    cleanup()

    user = await open()
    expect(word(/näkee/)).toHaveAttribute('aria-expanded', 'true')
    expect(word(/tyhjän/)).toHaveAttribute('aria-expanded', 'false')
    await startListening(user)
    expect(word(/näkee/)).toHaveAttribute('aria-expanded', 'true')
  })

  it('shows replies as they are read: corrected, with the changes marked', async () => {
    const user = await open()
    expect(screen.queryByText('You said, corrected')).not.toBeInTheDocument()

    await startListening(user)

    expect(screen.getAllByText('You said, corrected')).toHaveLength(1)
    expect([...document.querySelectorAll('[data-changed]')].map((el) => el.textContent)).toEqual(['lapun.'])
    expect(screen.getByText('Hei! Otan lappu.')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Feedback' })).not.toBeInTheDocument()

    await user.click(press('Close'))
    expect(screen.queryByText('You said, corrected')).not.toBeInTheDocument()
    expect(screen.getAllByRole('region', { name: 'Feedback' })).toHaveLength(2)
  })

  it('pauses, resumes and moves between messages', async () => {
    const user = await open()
    await startListening(user)

    await user.click(press('Pause'))
    await user.click(press('Play'))
    await playing(IDS[0])

    await user.click(press('Next message'))
    await playing(IDS[1])
    // Still goes on by itself after a pause.
    await user.click(press('Pause'))
    await user.click(press('Play'))
    fire('ended')
    await playing(IDS[2])

    await user.click(press('Previous message'))
    await playing(IDS[1])
  })

  it('can be paused while the audio is still being made', async () => {
    const user = await open({}, { audio: (query) => Response.json(narrationResponse(query.get('message_id') ?? '', 'pending')) })
    await user.click(listenButton()!)
    expect(within(player()).getByText('Getting the scene ready…')).toBeInTheDocument()

    await user.click(press('Pause'))
    expect(press('Play')).toBeInTheDocument()
  })

  it('skips a message whose audio cannot be made', async () => {
    const user = await open({}, { audio: (query) => Response.json(narrationResponse(query.get('message_id') ?? '', query.get('message_id') === IDS[1] ? 'unavailable' : 'ready')) })
    await startListening(user)
    fire('ended')
    await playing(IDS[2])
  })

  it('says so when no message has audio', async () => {
    const user = await open({}, { audio: (query) => Response.json(narrationResponse(query.get('message_id') ?? '', 'unavailable')) })
    await user.click(listenButton()!)
    expect(await within(player()).findByText("Couldn't load the audio")).toBeInTheDocument()
  })

  it('stops at the message when offline, and carries on from there', async () => {
    let offline = true
    const user = await open(
      {},
      {
        audio: (query) => {
          const id = query.get('message_id') ?? ''
          if (offline && id !== IDS[0]) return Promise.reject(new TypeError('Failed to fetch'))
          return Response.json(narrationResponse(id))
        },
      },
    )
    await startListening(user)
    fire('ended')
    expect(await within(player()).findByText("Couldn't load the audio")).toBeInTheDocument()
    expect(within(player()).getByText('2 of 5')).toBeInTheDocument()

    offline = false
    await user.click(press('Try again'))
    await playing(IDS[1])
  })

  it('tries once more with a new link when playback breaks, then skips', async () => {
    const user = await open()
    await startListening(user)

    fire('error')
    await playing(IDS[0])
    fire('error')
    await playing(IDS[1])
  })
})
