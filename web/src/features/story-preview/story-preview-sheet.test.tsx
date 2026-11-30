import { screen, waitFor } from '@testing-library/react'
import { saveSession } from '@/features/episode/saved-sessions'
import userEvent from '@testing-library/user-event'
import { fetchAuthSession, getCurrentUser } from 'aws-amplify/auth'
import { renderApp } from '@/test/app'
import { mockCalendarApi } from '@/test/calendar-api'

vi.mock('aws-amplify/auth', () => ({
  fetchAuthSession: vi.fn(),
  getCurrentUser: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
}))
vi.mock('aws-amplify/auth/cognito', () => ({
  cognitoUserPoolsTokenProvider: { setKeyValueStorage: vi.fn() },
}))

async function openTodaysPreview() {
  const user = userEvent.setup()
  const router = renderApp()
  await user.click(await screen.findByRole('button', { name: /See Story Details/ }))
  return { user, router, dialog: await screen.findByRole('dialog', { name: 'The Mystery of the Shadow' }) }
}

const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

beforeEach(() => {
  // See calendarResponse: Nov 24 is today (not started), Nov 22 a past unstarted story,
  // Nov 16 in progress, Nov 20 completed.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 24, 12))
  vi.mocked(getCurrentUser).mockResolvedValue({ username: 'learner', userId: 'u1' })
  vi.mocked(fetchAuthSession).mockResolvedValue({ tokens: { idToken: { toString: () => 'id-token' } } } as never)
  mockCalendarApi('2026-11-24')
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('Story Preview', () => {
  it("pops up over the calendar without changing the page's URL", async () => {
    const { router, dialog } = await openTodaysPreview()
    expect(dialog).toHaveTextContent('Tiistai • 24. Marraskuuta')
    expect(dialog).toHaveTextContent(/cozy café in Punavuori/)
    expect(dialog).toHaveTextContent('A1 Beginner')
    expect(dialog).toHaveTextContent('~12 min')
    expect(screen.getByRole('button', { name: 'Start Story Roleplay' })).toBeInTheDocument()
    expect(router.state.location.href).toBe('/')
    expect(router.history.length).toBe(1)
  })

  it.each([
    ['Back to Calendar', (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Back to Calendar' }))],
    ['the close button', (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Close preview' }))],
    ['Escape', (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Escape}')],
  ])('closes with %s', async (_, close) => {
    const { user } = await openTodaysPreview()
    await close(user)
    await closed()
    expect(screen.getByRole('heading', { name: 'November 2026' })).toBeInTheDocument()
  })

  it('opens for a past story the learner has not started', async () => {
    const user = userEvent.setup()
    renderApp()
    await user.click(await screen.findByRole('button', { name: /November 22, not started/ }))
    await user.click(screen.getByRole('button', { name: /See Story Details/ }))
    expect(await screen.findByRole('dialog')).toHaveTextContent('Sunnuntai • 22. Marraskuuta')
  })

  it('has no progress section for a story that has not been started', async () => {
    await openTodaysPreview()
    expect(screen.queryByText(/In Progress/)).not.toBeInTheDocument()
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
  })

  it('cannot be opened for a future day, which is not selectable', async () => {
    const user = userEvent.setup()
    renderApp()
    expect(await screen.findByRole('button', { name: /November 25, not yet available/ })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: /See Story Details/ }))
    expect(await screen.findByRole('dialog')).toHaveTextContent('24. Marraskuuta')
  })
})

describe('Story Preview (In Progress)', () => {
  it('shows how far the learner got and offers to continue', async () => {
    const user = userEvent.setup()
    renderApp()
    await user.click(await screen.findByRole('button', { name: /November 16, in progress/ }))
    await user.click(screen.getByRole('button', { name: /See Story Details/ }))

    const dialog = await screen.findByRole('dialog')
    const progress = screen.getByRole('progressbar', { name: 'Story Progress' })
    const percent = progress.getAttribute('aria-valuenow')
    expect(dialog).toHaveTextContent(`In Progress • ${percent}%`)
    expect(dialog).toHaveTextContent(`${percent}% Completed`)
    expect(dialog).toHaveTextContent(/Turn \d+ of 12 completed/)
    expect(screen.getByRole('button', { name: 'Continue Story Roleplay' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Start Story Roleplay' })).not.toBeInTheDocument()
  })

  it('opens from Resume on a catch-up story', async () => {
    const user = userEvent.setup()
    renderApp()
    await user.click((await screen.findAllByRole('button', { name: /^Resume/ }))[0])
    expect(await screen.findByRole('progressbar')).toBeInTheDocument()
  })
})

describe('Story Preview (Completed)', () => {
  async function openCompleted() {
    const user = userEvent.setup()
    renderApp()
    await user.click(await screen.findByRole('button', { name: /November 20, completed/ }))
    await user.click(screen.getByRole('button', { name: /See Story Details/ }))
    return screen.findByRole('dialog')
  }

  it('summarises the finished story and offers a replay or a review', async () => {
    saveSession('2026-11-20', 'session-1')
    const dialog = await openCompleted()
    expect(dialog).toHaveTextContent('Perjantai • 20. Marraskuuta')
    expect(dialog).toHaveTextContent('Completed')
    expect(dialog).toHaveTextContent('15 Grammar Concepts')
    expect(dialog).toHaveTextContent('Story Completed')
    expect(dialog).toHaveTextContent('12 Turns Complete')
    expect(screen.getByRole('button', { name: 'Replay Story' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Review Conversation' })).toBeInTheDocument()
  })

  it('has no progress bar or start button', async () => {
    await openCompleted()
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    expect(screen.queryByText(/In Progress/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Start Story Roleplay|Continue Story Roleplay/ })).not.toBeInTheDocument()
  })
})
