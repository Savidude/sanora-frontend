import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fetchAuthSession, getCurrentUser } from 'aws-amplify/auth'
import { renderApp } from '@/test/app'
import { continueMessageId, continueMistakeResponse, historyMessageId, historyResponse, initializeResponse, mockStoryApi } from '@/test/episode-api'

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

function remock(options: Parameters<typeof mockStoryApi>[1]) {
  fetchMock.mockRestore()
  fetchMock = mockStoryApi('2026-11-24', options)
}

const clarifyCalls = () => fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/chat/clarify'))
const askPill = () => screen.getByRole('button', { name: /Ask about this feedback/ })
const questionBox = () => screen.getByRole('textbox', { name: 'Your question about this feedback' })
const popup = () => screen.getByRole('dialog', { name: /Clarification/ })

function deferred() {
  let resolve!: (response: Response) => void
  const promise = new Promise<Response>((done) => (resolve = done))
  return { promise, resolve }
}

async function reviewedReply(user: ReturnType<typeof userEvent.setup>) {
  renderApp('/story/2026-11-24')
  await screen.findByRole('article', { name: 'Scene 1' })
  await user.type(screen.getByRole('textbox', { name: 'Your reply in Finnish' }), 'Soudan lähemmäs saari')
  await user.click(screen.getByRole('button', { name: /Send/ }))
  await screen.findByRole('article', { name: 'Scene 2' })
}

async function ask(user: ReturnType<typeof userEvent.setup>, question: string) {
  await user.type(questionBox(), question)
  await user.click(within(popup()).getByRole('button', { name: /^Ask/ }))
}

describe('Clarifying a review', () => {
  it('asks about the review of a reply and shows the answer under the question', async () => {
    const user = userEvent.setup()
    await reviewedReply(user)
    expect(continueMessageId).toBeTruthy()

    await user.click(askPill())
    // The popup shows which message is meant: what the learner said, and the tutor's comment on it.
    const summary = within(popup()).getByRole('region', { name: 'Feedback being asked about' })
    expect(summary).toHaveTextContent('“Soudan lähemmäs saari”')
    expect(summary).toHaveTextContent('Soudan lähemmäs saarta.')
    expect(summary).toHaveTextContent('Your meaning is completely clear.')
    expect(popup()).toHaveTextContent('Turn 1 feedback')

    await ask(user, 'Why saarta and not saari?')
    expect(await within(popup()).findByText('is partitive.', { exact: false })).toBeInTheDocument()
    expect(within(popup()).getByText('Why saarta and not saari?')).toBeInTheDocument()
    expect(within(popup()).getByText('saarta', { selector: 'strong' })).toBeInTheDocument()
    expect(clarifyCalls()).toHaveLength(1)
    expect(clarifyCalls()[0][1]).toEqual(
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ session_id: initializeResponse.session_id, message_id: continueMessageId, question: 'Why saarta and not saari?' }),
        headers: expect.objectContaining({ Authorization: 'id-token' }),
      }),
    )
    expect(questionBox()).toHaveValue('')
  })

  it('keeps the answer on the review after the popup closes, and a follow-up is a request of its own', async () => {
    const user = userEvent.setup()
    await reviewedReply(user)
    await user.click(askPill())
    await ask(user, 'First?')
    await within(popup()).findByText('is partitive.', { exact: false })
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    expect(askPill()).toHaveTextContent('1')
    await user.click(askPill())
    expect(within(popup()).getByText('First?')).toBeInTheDocument()
    await ask(user, 'Second?')
    await vi.waitFor(() => expect(within(popup()).getAllByText('is partitive.', { exact: false })).toHaveLength(2))
    // Nothing from the first exchange is sent with the second: the backend remembers none of it.
    expect(JSON.parse(clarifyCalls()[1][1]!.body as string)).toEqual({ session_id: initializeResponse.session_id, message_id: continueMessageId, question: 'Second?' })
  })

  it('can be asked while the next scene is still loading, without holding the story up', async () => {
    const advance = deferred()
    remock({ advance: () => advance.promise })
    const user = userEvent.setup()
    renderApp('/story/2026-11-24')
    await screen.findByRole('article', { name: 'Scene 1' })
    await user.type(screen.getByRole('textbox', { name: 'Your reply in Finnish' }), 'Soudan lähemmäs saari')
    await user.click(screen.getByRole('button', { name: /Send/ }))
    expect(await screen.findByText('Tutor is writing…')).toBeInTheDocument()

    await user.click(askPill())
    await ask(user, 'Why?')
    await within(popup()).findByText('is partitive.', { exact: false })
    await user.keyboard('{Escape}')

    advance.resolve(Response.json(continueMistakeResponse))
    expect(await screen.findByRole('article', { name: 'Scene 2' })).toBeInTheDocument()
    expect(askPill()).toHaveTextContent('1')
  })

  it('waits for the answer: the box is disabled while the question is in flight', async () => {
    const answer = deferred()
    remock({ clarify: () => answer.promise })
    const user = userEvent.setup()
    await reviewedReply(user)
    await user.click(askPill())
    await ask(user, 'Why?')

    expect(within(popup()).getByRole('status')).toHaveTextContent('Tutor is thinking')
    expect(questionBox()).toBeDisabled()
    expect(within(popup()).getByRole('button', { name: /Asking/ })).toBeDisabled()
    expect(within(popup()).getByText('Why?')).toBeInTheDocument()

    answer.resolve(Response.json({ session_id: initializeResponse.session_id, answer: 'Line one.\nLine two.' }))
    const text = (await within(popup()).findByText(/Line one\./)).closest('p')!
    // A single line break inside the answer stays a line break.
    expect(text.innerHTML).toContain('<br>')
    expect(text).toHaveTextContent('Line one.Line two.')
    expect(questionBox()).toBeEnabled()
    expect(clarifyCalls()).toHaveLength(1)
  })

  it('does not send an empty question', async () => {
    const user = userEvent.setup()
    await reviewedReply(user)
    await user.click(askPill())
    const send = within(popup()).getByRole('button', { name: /^Ask/ })
    expect(send).toBeDisabled()
    await user.type(questionBox(), '   ')
    expect(send).toBeDisabled()
    expect(questionBox()).toHaveAttribute('maxlength', '2000')
    expect(clarifyCalls()).toHaveLength(0)
  })

  it.each([502, 503])('shows a retryable error on %i and keeps the question in the box', async (status) => {
    let calls = 0
    remock({ clarify: () => (++calls === 1 ? new Response('Boom', { status }) : Response.json({ session_id: initializeResponse.session_id, answer: 'Second time lucky.' })) })
    const user = userEvent.setup()
    await reviewedReply(user)
    await user.click(askPill())
    await ask(user, 'Why saarta?')

    expect(await within(popup()).findByRole('alert')).toHaveTextContent("The tutor couldn't answer just now. Please try again.")
    expect(questionBox()).toHaveValue('Why saarta?')
    expect(questionBox()).toBeEnabled()
    expect(within(popup()).queryByText('Tutor is thinking…', { exact: false })).not.toBeInTheDocument()

    await user.click(within(popup()).getByRole('button', { name: /^Ask/ }))
    expect(await within(popup()).findByText('Second time lucky.')).toBeInTheDocument()
    expect(within(popup()).queryByRole('alert')).not.toBeInTheDocument()
    expect(questionBox()).toHaveValue('')
  })

  it("says the feedback can't be explained on 409, and disables asking about that message", async () => {
    remock({ clarify: () => new Response('Conflict', { status: 409 }) })
    const user = userEvent.setup()
    await reviewedReply(user)
    await user.click(askPill())
    await ask(user, 'Why?')

    expect(await within(popup()).findByRole('alert')).toHaveTextContent("This feedback can't be explained.")
    expect(questionBox()).toBeDisabled()
    await user.keyboard('{Escape}')
    expect(askPill()).toBeDisabled()
  })

  it('hides the control when the backend stored no message ID', async () => {
    remock({ continue: () => Response.json({ session_id: initializeResponse.session_id, response_review: continueMistakeResponse.response_review, message_id: null }) })
    const user = userEvent.setup()
    await reviewedReply(user)

    expect(screen.getByRole('region', { name: 'Feedback' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Ask about this/ })).not.toBeInTheDocument()
  })

  it('works on reviews rebuilt from the history, and not on those without a message ID', async () => {
    remock({ history: () => Response.json(historyResponse) })
    const user = userEvent.setup()
    renderApp(`/story/2026-11-16?session=${historyResponse.session_id}`)
    await screen.findByRole('article', { name: 'Scene 2' })

    await user.click(askPill())
    expect(within(popup()).getByRole('region', { name: 'Feedback being asked about' })).toHaveTextContent('“Otan viestin ja luen sen”')
    await ask(user, 'Is viesti the right word?')
    await within(popup()).findByText('is partitive.', { exact: false })
    expect(JSON.parse(clarifyCalls()[0][1]!.body as string)).toEqual({
      session_id: historyResponse.session_id,
      message_id: historyMessageId,
      question: 'Is viesti the right word?',
    })
  })

  it('hides the control for older messages that have no ID', async () => {
    remock({
      history: () =>
        Response.json({
          ...historyResponse,
          messages: historyResponse.messages.map((message) => (message.role === 'user' ? { ...message, message_id: undefined } : message)),
        }),
    })
    renderApp(`/story/2026-11-16?session=${historyResponse.session_id}`)
    await screen.findByRole('article', { name: 'Scene 2' })

    expect(screen.getByRole('region', { name: 'Feedback' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Ask about this/ })).not.toBeInTheDocument()
  })
})
