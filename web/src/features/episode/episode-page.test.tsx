import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fetchAuthSession, getCurrentUser } from 'aws-amplify/auth'
import { renderApp } from '@/test/app'
import {
  annotatedResponse,
  continueCorrectResponse,
  continueTwoCorrectionsResponse,
  continueMistakeResponse,
  historyResponse,
  initializeResponse,
  mockStoryApi,
  translatedMessage,
} from '@/test/episode-api'

vi.mock('aws-amplify/auth', () => ({
  fetchAuthSession: vi.fn(),
  getCurrentUser: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
}))
vi.mock('aws-amplify/auth/cognito', () => ({
  cognitoUserPoolsTokenProvider: { setKeyValueStorage: vi.fn() },
}))

let fetchMock: ReturnType<typeof mockStoryApi>

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 24, 12))
  vi.mocked(getCurrentUser).mockResolvedValue({ username: 'learner', userId: 'u1', signInDetails: { loginId: 'learner@example.com' } })
  vi.mocked(fetchAuthSession).mockResolvedValue({ tokens: { idToken: { toString: () => 'id-token' } } } as never)
  fetchMock = mockStoryApi('2026-11-24')
  localStorage.clear()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const firstScene = () => screen.findByRole('article', { name: 'Scene 1' })
const historyCalls = () => fetchMock.mock.calls.filter(([url]) => String(url).includes('/chat/history'))
const initializeCalls = () => fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/chat/initialize'))

describe('EpisodePage', () => {
  it('opens from the story preview and starts the story with initialize', async () => {
    const user = userEvent.setup()
    const router = renderApp()
    await user.click(await screen.findByRole('button', { name: /See Story Details/ }))
    await user.click(await screen.findByRole('button', { name: /Start Story Roleplay/ }))

    expect(router.state.location.pathname).toBe('/story/2026-11-24')
    expect(await firstScene()).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.test/prod/api/v1/daily/chat/initialize',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ date: '2026-11-24' }),
        headers: expect.objectContaining({ Authorization: 'id-token' }),
      }),
    )
    expect(initializeCalls()).toHaveLength(1)
    // Title and opening scene come from the calendar.
    expect(screen.getByRole('heading', { level: 1, name: 'The Mystery of the Shadow' })).toBeInTheDocument()
    expect(screen.getByText(/You arrive at a cozy café in Punavuori/)).toBeInTheDocument()
  })

  it('remembers the session it starts', async () => {
    renderApp('/story/2026-11-24')
    expect(await firstScene()).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('sanora.episode-sessions')!)).toEqual({ '2026-11-24': initializeResponse.session_id })
  })

  it('starts a story in progress afresh when this browser has no session for it', async () => {
    const user = userEvent.setup()
    renderApp()
    await openStoryInProgress(user)

    expect(await firstScene()).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching(/initialize$/), expect.objectContaining({ body: JSON.stringify({ date: '2026-11-16' }) }))
    expect(historyCalls()).toHaveLength(0)
    await expectTurnLabel('Turn 1 of 63')
  })

  it('continues a story in progress from its history', async () => {
    localStorage.setItem('sanora.episode-sessions', JSON.stringify({ '2026-11-16': historyResponse.session_id }))
    const user = userEvent.setup()
    const router = renderApp()
    await openStoryInProgress(user)

    expect(await screen.findByRole('article', { name: 'Scene 2' })).toBeInTheDocument()
    expect(router.state.location.search).toEqual({ session: historyResponse.session_id })
    expect(fetchMock).toHaveBeenCalledWith(
      `https://api.example.test/prod/api/v1/daily/chat/history?session_id=${historyResponse.session_id}`,
      expect.objectContaining({ method: 'GET', headers: expect.objectContaining({ Authorization: 'id-token' }) }),
    )
    expect(initializeCalls()).toHaveLength(0)
    await expectTurnLabel('Turn 2 of 25')

    // The earlier scene, the learner's reply and its review are all back.
    expect(screen.getByRole('article', { name: 'Scene 1' })).toHaveTextContent(/Arthur palaa/)
    expect(screen.getByText('“Otan viestin ja luen sen”')).toBeInTheDocument()
    expect(screen.getByText('I take the message and read it.')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Feedback' })).toHaveTextContent(/Great!/)
    // Quotes escaped twice by the backend show as plain quotes.
    const scene2 = screen.getByRole('article', { name: 'Scene 2' })
    expect(scene2).toHaveTextContent(/lukee: "Lähde/)
    expect(scene2.textContent).not.toContain('\\')

    // Replies go on in the same session.
    await sendReply(user, 'Menen keittiöön')
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/continue$/),
      expect.objectContaining({ body: JSON.stringify({ session_id: historyResponse.session_id, message: 'Menen keittiöön' }) }),
    )
    expect(await screen.findByRole('article', { name: 'Scene 3' })).toBeInTheDocument()
  })

  it('offers to start over when the history cannot be loaded', async () => {
    fetchMock.mockRestore()
    fetchMock = mockStoryApi('2026-11-24', { history: () => new Response('Not found', { status: 404 }) })
    const user = userEvent.setup()
    renderApp('/story/2026-11-16?session=gone')

    expect(await screen.findByRole('heading', { name: "Couldn't load your progress" })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Start from the beginning' }))
    expect(await firstScene()).toBeInTheDocument()
    expect(initializeCalls()).toHaveLength(1)
  })

  it('shows the message with its glosses under the words, and the last sentence as the question', async () => {
    renderApp('/story/2026-11-24')
    const scene = await firstScene()

    const gloss = (word: string) => within(scene).getByText(word, { selector: 'span.font-semibold' }).parentElement!
    expect(gloss('tumman varjon')).toHaveTextContent('dark shadow')
    expect(gloss('lasisaarella')).toHaveTextContent('on the glass island')
    expect(gloss('ruosteisen metallilaatikon')).toHaveTextContent('rusted metal box')
    expect(gloss('veden rajaa')).toHaveTextContent("water's edge")
    expect(gloss('laatikon sisällä')).toHaveTextContent('inside the box')

    const question = within(scene).getByText('Kysymys').parentElement!
    expect(question).toHaveTextContent(/^KysymysSoudatko.*lähemmäs.*saarta katsomaan, mitä laatikon sisällä.*on\?$/)
    expect(question).not.toHaveTextContent('Näet')
    await expectTurnLabel('Turn 1 of 63')
  })

  it('shows glosses straight away and other translations when a word is tapped', async () => {
    const user = userEvent.setup()
    fetchMock.mockRestore()
    fetchMock = mockStoryApi('2026-11-24', { initialize: () => Response.json({ ...initializeResponse, message: translatedMessage }) })
    renderApp('/story/2026-11-24')
    const scene = await firstScene()

    // Hard words keep their gloss on show, and no markup leaks through.
    expect(within(scene).getByText('istuutuu', { selector: 'span.font-semibold' }).parentElement).toHaveTextContent('sits down')
    // A word is either help or a gloss, never both: help words have nothing more to tap.
    expect(within(scene).queryByRole('button', { name: /istuutuu/ })).not.toBeInTheDocument()
    expect(scene).not.toHaveTextContent(/\[\[|\]\]/)
    expect(within(scene).getByText('Kysymys').parentElement).toHaveTextContent(/^KysymysOtatko.*lukee\?$/)

    // Other words keep their English hidden until tapped.
    const word = within(scene).getByRole('button', { name: 'tyhjän' })
    expect(word).toHaveAttribute('aria-expanded', 'false')
    expect(within(scene).queryByText('empty')).not.toBeInTheDocument()

    await user.click(word)
    expect(word).toHaveAttribute('aria-expanded', 'true')
    expect(within(word).getByText('empty')).toBeVisible()
    expect(within(scene).queryByText('cup')).not.toBeInTheDocument()

    await user.click(word)
    expect(within(scene).queryByText('empty')).not.toBeInTheDocument()
  })

  it('shows an annotated scene with its help, and taps reveal the rest', async () => {
    const user = userEvent.setup()
    fetchMock.mockRestore()
    fetchMock = mockStoryApi('2026-11-24', { initialize: () => Response.json(annotatedResponse) })
    renderApp('/story/2026-11-24')
    const scene = await firstScene()

    // Hard words show their help straight away; the text itself is used as sent.
    expect(within(scene).getByText('istuutuu', { selector: 'span.font-semibold' }).parentElement).toHaveTextContent('sits down')
    // A word is either help or a gloss, never both: help words have nothing more to tap.
    expect(within(scene).queryByRole('button', { name: /istuutuu/ })).not.toBeInTheDocument()
    expect(scene).toHaveTextContent('Siinä lukee: "Lähde (leave) nyt."')
    expect(within(scene).getByText('Kysymys').parentElement).toHaveTextContent(/^KysymysOtatko.*lapun\?$/)

    const word = within(scene).getByRole('button', { name: 'tyhjän' })
    expect(within(scene).queryByText('empty')).not.toBeInTheDocument()
    await user.click(word)
    expect(within(word).getByText('empty')).toBeVisible()

    // Unannotated words are plain text.
    expect(within(scene).queryByRole('button', { name: 'Arthur' })).not.toBeInTheDocument()
  })

  it('shows the English translation and hints on request', async () => {
    const user = userEvent.setup()
    renderApp('/story/2026-11-24')
    const scene = await firstScene()
    const translation = within(scene).getByText(/You see a dark shadow move across the glass island/)
    expect(translation).not.toBeVisible()

    await user.click(within(scene).getByRole('button', { name: 'English translation' }))
    expect(translation).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Hints' }))
    expect(screen.getByText('soutaa')).toBeVisible()
    expect(screen.getByText('to row')).toBeVisible()
    expect(screen.getByText('to investigate')).toBeVisible()
  })

  it('offers to try again when the story cannot be started', async () => {
    const user = userEvent.setup()
    fetchMock.mockRestore()
    fetchMock = mockStoryApi('2026-11-24', { initialize: () => new Response('Boom', { status: 502 }) })
    renderApp('/story/2026-11-24')

    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText("Couldn't start this story")).toBeInTheDocument()
    expect(within(alert).getByText('Request failed (502).')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Your reply in Finnish' })).not.toBeInTheDocument()

    fetchMock.mockRestore()
    fetchMock = mockStoryApi('2026-11-24')
    await user.click(within(alert).getByRole('button', { name: /Try again/ }))
    expect(await firstScene()).toBeInTheDocument()
  })

  it('sends the reply with the session ID and shows the review and the next scene', async () => {
    const user = userEvent.setup()
    renderApp('/story/2026-11-24')
    await firstScene()
    await sendReply(user, 'Soudan lähemmäs saari')

    expect(await screen.findByRole('article', { name: 'Scene 2' })).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.test/prod/api/v1/daily/chat/continue',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ session_id: 'a9df9bf916f149f5a02548b04d2b3f41', message: 'Soudan lähemmäs saari' }),
        headers: expect.objectContaining({ Authorization: 'id-token' }),
      }),
    )
    expect(screen.getByText('“Soudan lähemmäs saari”')).toBeInTheDocument()
    expect(screen.getByText('Has a correction')).toBeInTheDocument()

    const feedback = screen.getByRole('region', { name: 'Feedback' })
    expect(within(feedback).getByText('Good effort!')).toBeInTheDocument()
    expect(within(feedback).getByText('Correction', { selector: 'button span' })).toBeInTheDocument()
    expect(within(feedback).getByText('Your meaning is completely clear. Just check the case ending for the island.')).toBeInTheDocument()
    expect(within(feedback).getByText('saari', { selector: 'del' })).toBeInTheDocument()
    expect(within(feedback).getByText('Soudan lähemmäs saarta.')).toBeInTheDocument()
    expect(within(feedback).getByText('I row closer to the island.')).toBeInTheDocument()
    // The explanation's `code` and **bold** markup is rendered, not shown.
    expect(within(feedback).getByText('saarta', { selector: 'strong' })).toBeInTheDocument()
    expect(within(feedback).getByText('lähemmäs', { selector: 'code' })).toBeInTheDocument()
    expect(feedback).not.toHaveTextContent(/\*\*|`/)

    const next = screen.getByRole('article', { name: 'Scene 2' })
    expect(within(next).getByText('majakanvartija', { selector: 'span.font-semibold' }).parentElement).toHaveTextContent('lighthouse guard')
    await expectTurnLabel('Turn 2 of 63')
    expect(screen.getByRole('textbox', { name: 'Your reply in Finnish' })).toHaveValue('')
  })

  it('shows a correct reply with its translation', async () => {
    const user = userEvent.setup()
    fetchMock.mockRestore()
    fetchMock = mockStoryApi('2026-11-24', { turn: continueCorrectResponse })
    renderApp('/story/2026-11-24')
    await firstScene()
    await sendReply(user, 'Soudan lähemmäs saarta')

    const feedback = await screen.findByRole('region', { name: 'Feedback' })
    expect(within(feedback).getByText('Great job!')).toBeInTheDocument()
    expect(within(feedback).getByText('100% correct')).toBeInTheDocument()
    expect(within(feedback).queryByText('Your mistake')).not.toBeInTheDocument()
    expect(screen.getByText('Accepted')).toBeInTheDocument()
    expect(screen.getByText('I row closer to the island.')).toBeInTheDocument()
  })

  it('explains a mistake and lists the corrections', async () => {
    const user = userEvent.setup()
    fetchMock.mockRestore()
    fetchMock = mockStoryApi('2026-11-24', { turn: continueTwoCorrectionsResponse })
    renderApp('/story/2026-11-24')
    await firstScene()
    await sendReply(user, 'Souda lähemmäs')

    const feedback = await screen.findByRole('region', { name: 'Feedback' })
    expect(screen.getByText('Has a correction')).toBeInTheDocument()
    expect(within(feedback).getByText('Close!')).toBeInTheDocument()
    expect(within(feedback).getByText('Souda', { selector: 'del' })).toBeInTheDocument()
    expect(within(feedback).getByText('Possible corrections')).toBeInTheDocument()
    expect(within(feedback).getAllByRole('listitem')).toHaveLength(2)
  })

  it('shows the ending when the story is complete', async () => {
    const user = userEvent.setup()
    fetchMock.mockRestore()
    fetchMock = mockStoryApi('2026-11-24', {
      initialize: () => Response.json({ ...initializeResponse, current_story_state: 63 }),
      turn: {
        ...continueMistakeResponse,
        message: 'Majakan valo syttyy, ja tarina päättyy. Kiitos!',
        hints: [],
        current_story_state: 63,
        story_complete: true,
      },
    })
    renderApp('/story/2026-11-24')
    await firstScene()
    await sendReply(user, 'Soudan lähemmäs saari')

    const ending = await screen.findByRole('article', { name: 'Story ending' })
    expect(ending).toHaveTextContent('Majakan valo syttyy, ja tarina päättyy. Kiitos!')
    expect(within(ending).queryByText('Kysymys')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Story complete' })).toBeInTheDocument()
    await expectTurnLabel('Complete')
    expect(screen.queryByRole('textbox', { name: 'Your reply in Finnish' })).not.toBeInTheDocument()
  })
})

const conflict = () => new Response('Conflict', { status: 409 })
const callsTo = (path: string) => fetchMock.mock.calls.filter(([url]) => String(url).endsWith(path))
const replyBox = () => screen.getByRole('textbox', { name: 'Your reply in Finnish' })

function deferred() {
  let resolve!: (response: Response) => void
  const promise = new Promise<Response>((done) => (resolve = done))
  return { promise, resolve }
}

describe('EpisodePage turns (review, then story)', () => {
  it('shows the review first, then the next scene, with one continue and one advance call', async () => {
    const advance = deferred()
    fetchMock.mockRestore()
    fetchMock = mockStoryApi('2026-11-24', {
      // The repeated review in `advance` is ignored: the one from `continue` is already shown.
      advance: () => advance.promise,
    })
    const user = userEvent.setup()
    renderApp('/story/2026-11-24')
    await firstScene()
    await sendReply(user, 'Soudan lähemmäs saari')

    const feedback = await screen.findByRole('region', { name: 'Feedback' })
    expect(within(feedback).getByText('Good effort!')).toBeInTheDocument()
    expect(screen.getByText('Tutor is writing…')).toBeInTheDocument()
    expect(screen.queryByRole('article', { name: 'Scene 2' })).not.toBeInTheDocument()
    expect(replyBox()).toBeDisabled()
    expect(callsTo('/chat/advance')[0][1]).toEqual(expect.objectContaining({ body: JSON.stringify({ session_id: initializeResponse.session_id }) }))

    advance.resolve(Response.json({ ...continueMistakeResponse, response_review: { feedback: 'Repeated review!', translation_en: null, error_details: null } }))
    expect(await screen.findByRole('article', { name: 'Scene 2' })).toBeInTheDocument()
    expect(screen.queryByText('Tutor is writing…')).not.toBeInTheDocument()
    expect(screen.getAllByRole('region', { name: 'Feedback' })).toHaveLength(1)
    expect(screen.queryByText('Repeated review!')).not.toBeInTheDocument()
    expect(replyBox()).toBeEnabled()
    expect(callsTo('/chat/continue')).toHaveLength(1)
    expect(callsTo('/chat/advance')).toHaveLength(1)
  })

  it('puts the session in the URL once the story starts, so a reload resumes it', async () => {
    const router = renderApp('/story/2026-11-24')
    await firstScene()
    await vi.waitFor(() => expect(router.state.location.search).toEqual({ session: initializeResponse.session_id }))
    expect(initializeCalls()).toHaveLength(1)
    expect(historyCalls()).toHaveLength(0)
  })

  it('goes on with the story when continue fails but the reply was reviewed', async () => {
    fetchMock.mockRestore()
    fetchMock = mockStoryApi('2026-11-24', { continue: () => new Response('Boom', { status: 502 }) })
    const user = userEvent.setup()
    renderApp('/story/2026-11-24')
    await firstScene()
    await sendReply(user, 'Soudan lähemmäs saari')

    expect(await screen.findByRole('article', { name: 'Scene 2' })).toBeInTheDocument()
    // The review comes from the advance response instead.
    expect(within(screen.getByRole('region', { name: 'Feedback' })).getByText('Good effort!')).toBeInTheDocument()
    expect(screen.getByText('“Soudan lähemmäs saari”')).toBeInTheDocument()
    expect(callsTo('/chat/continue')).toHaveLength(1)
  })

  it('gives the reply back when continue fails and it was not reviewed, and does not resend it', async () => {
    fetchMock.mockRestore()
    fetchMock = mockStoryApi('2026-11-24', { continue: () => new Response('Boom', { status: 500 }), advance: conflict })
    const user = userEvent.setup()
    renderApp('/story/2026-11-24')
    await firstScene()
    await sendReply(user, 'Soudan lähemmäs')

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't get the tutor's answer. Request failed (500).")
    expect(replyBox()).toHaveValue('Soudan lähemmäs')
    expect(replyBox()).toBeEnabled()
    expect(callsTo('/chat/continue')).toHaveLength(1)
    expect(screen.queryByText('“Soudan lähemmäs”')).not.toBeInTheDocument()
    expect(screen.queryByRole('article', { name: 'Scene 2' })).not.toBeInTheDocument()
  })

  it('catches the story up from the history when continue says an earlier reply is waiting', async () => {
    const waiting = { ...historyResponse, messages: historyResponse.messages.slice(0, 2) }
    fetchMock.mockRestore()
    fetchMock = mockStoryApi('2026-11-24', {
      continue: conflict,
      history: () => Response.json({ ...waiting, session_id: initializeResponse.session_id }),
      advance: () => Response.json(historyResponse.messages[2].role === 'tutor' ? { ...historyResponse.messages[2].tutor_response, session_id: initializeResponse.session_id } : {}),
    })
    const user = userEvent.setup()
    renderApp('/story/2026-11-24')
    await firstScene()
    await sendReply(user, 'Uusi vastaus')

    expect(await screen.findByRole('alert')).toHaveTextContent("Your previous reply was still being answered, so this one wasn't sent.")
    expect(replyBox()).toHaveValue('Uusi vastaus')
    expect(screen.getByText('“Otan viestin ja luen sen”')).toBeInTheDocument()
    expect(screen.getByRole('article', { name: 'Scene 2' })).toHaveTextContent(/Sinä luet/)
    await expectTurnLabel('Turn 2 of 25')
    expect(callsTo('/chat/continue')).toHaveLength(1)
  })

  it('retries advance once, then offers a retry button', async () => {
    let advanceCalls = 0
    fetchMock.mockRestore()
    fetchMock = mockStoryApi('2026-11-24', {
      advance: () => (++advanceCalls <= 2 ? new Response('Boom', { status: 503 }) : Response.json(continueMistakeResponse)),
    })
    const user = userEvent.setup()
    renderApp('/story/2026-11-24')
    await firstScene()
    await sendReply(user, 'Soudan lähemmäs saari')

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("Couldn't get the next part of the story")
    expect(alert).toHaveTextContent('Request failed (503).')
    expect(advanceCalls).toBe(2)
    expect(replyBox()).toBeDisabled()
    // The review stays; only the story is missing.
    expect(screen.getByRole('region', { name: 'Feedback' })).toBeInTheDocument()

    await user.click(within(alert).getByRole('button', { name: /Retry/ }))
    expect(await screen.findByRole('article', { name: 'Scene 2' })).toBeInTheDocument()
    expect(advanceCalls).toBe(3)
    expect(callsTo('/chat/continue')).toHaveLength(1)
    expect(replyBox()).toBeEnabled()
  })

  it('reloads the history when advance says the story already went on', async () => {
    fetchMock.mockRestore()
    fetchMock = mockStoryApi('2026-11-24', {
      advance: conflict,
      history: () => Response.json({ ...historyResponse, session_id: initializeResponse.session_id }),
    })
    const user = userEvent.setup()
    renderApp('/story/2026-11-24')
    await firstScene()
    await sendReply(user, 'Otan viestin ja luen sen')

    await expectTurnLabel('Turn 2 of 25')
    expect(screen.getByRole('article', { name: 'Scene 2' })).toHaveTextContent(/Sinä luet/)
    expect(screen.getAllByRole('region', { name: 'Feedback' })).toHaveLength(1)
    expect(replyBox()).toBeEnabled()
  })

  it('finishes a turn left halfway when resuming: history ending with a reply calls advance', async () => {
    const waiting = { ...historyResponse, messages: historyResponse.messages.slice(0, 2) }
    const next = historyResponse.messages[2]
    fetchMock.mockRestore()
    fetchMock = mockStoryApi('2026-11-24', {
      history: () => Response.json(waiting),
      advance: () => Response.json(next.role === 'tutor' ? { ...next.tutor_response, session_id: historyResponse.session_id } : {}),
    })
    renderApp(`/story/2026-11-16?session=${historyResponse.session_id}`)

    expect(await screen.findByRole('article', { name: 'Scene 2' })).toHaveTextContent(/Sinä luet/)
    // The review for the last reply comes from the advance response.
    expect(within(screen.getByRole('region', { name: 'Feedback' })).getByText('Great!')).toBeInTheDocument()
    expect(callsTo('/chat/advance')).toHaveLength(1)
    expect(replyBox()).toBeEnabled()
  })

  it('shows the history as it is when there is nothing to advance on resume', async () => {
    const waiting = { ...historyResponse, messages: historyResponse.messages.slice(0, 2) }
    fetchMock.mockRestore()
    fetchMock = mockStoryApi('2026-11-24', { history: () => Response.json(waiting), advance: conflict })
    renderApp(`/story/2026-11-16?session=${historyResponse.session_id}`)

    expect(await screen.findByText('“Otan viestin ja luen sen”')).toBeInTheDocument()
    expect(screen.queryByRole('article', { name: 'Scene 2' })).not.toBeInTheDocument()
    expect(callsTo('/chat/advance')).toHaveLength(1)
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't get the next part of the story")
    expect(replyBox()).toBeDisabled()
  })
})

async function openStoryInProgress(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: /November 16, in progress/ }))
  await user.click(screen.getByRole('button', { name: /See Story Details/ }))
  await user.click(await screen.findByRole('button', { name: /Continue Story Roleplay/ }))
}

/** The header pill shows a percentage first; toggle it to the turn count. */
async function expectTurnLabel(label: string) {
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'Show progress as a turn count' }))
  expect(await screen.findByText(label)).toBeInTheDocument()
}

async function sendReply(user: ReturnType<typeof userEvent.setup>, text: string) {
  await user.type(screen.getByRole('textbox', { name: 'Your reply in Finnish' }), text)
  await user.click(screen.getByRole('button', { name: /Send/ }))
}
