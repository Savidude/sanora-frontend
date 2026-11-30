import { screen, waitFor, within } from '@testing-library/react'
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

let fetchMock: ReturnType<typeof mockCalendarApi>

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 24, 12))
  vi.mocked(getCurrentUser).mockResolvedValue({ username: 'learner', userId: 'u1', signInDetails: { loginId: 'learner@example.com' } })
  vi.mocked(fetchAuthSession).mockResolvedValue({ tokens: { idToken: { toString: () => 'id-token' } } } as never)
  fetchMock = mockCalendarApi('2026-11-24')
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const todayButton = () => screen.findByRole('button', { name: /Tuesday, November 24, today, not started/ })

describe('CalendarPage', () => {
  it("loads the month from the API with the user's ID token", async () => {
    renderApp()
    await todayButton()
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.test/prod/api/v1/daily/select/calendar/2026-11',
      expect.objectContaining({ method: 'GET', headers: expect.objectContaining({ Authorization: 'id-token' }) }),
    )
  })

  it("shows the month with today's story selected", async () => {
    renderApp()
    expect(await todayButton()).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('heading', { name: 'November 2026' })).toBeInTheDocument()
    expect(screen.getByText("Today's Mission")).toBeInTheDocument()
    // The API's title arrives wrapped in quotes.
    expect(screen.getByRole('heading', { name: 'The Mystery of the Shadow' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /November 25, not yet available/ })).toBeDisabled()
  })

  it('shows the grammar concepts the story covers, by name', async () => {
    renderApp()
    await todayButton()
    expect(screen.getByText('15 concepts')).toBeInTheDocument()
    expect(screen.getByText('Action verbs')).toBeInTheDocument()
    expect(screen.queryByText(/where_to_where_from|Where to\/where/)).not.toBeInTheDocument()
  })

  it('previews a past day when it is tapped', async () => {
    const user = userEvent.setup()
    renderApp()
    await user.click(await screen.findByRole('button', { name: /November 16, in progress/ }))

    const card = screen.getByRole('article')
    expect(within(card).getByText(/Catch up • \d+%/)).toBeInTheDocument()
    expect(within(card).getByText(/Nov 16/)).toBeInTheDocument()
  })

  it('lists unfinished past stories to catch up on', async () => {
    renderApp()
    const section = (await screen.findByRole('heading', { name: 'Catch Up Stories' })).closest('section')!
    expect(within(section).getAllByRole('button', { name: /^Resume/ })).toHaveLength(2)
    // Nov 16 is 6 of 12 states in, at a minute per state.
    expect(within(section).getByText('6m left')).toBeInTheDocument()
  })

  it('fetches the previous month when going back', async () => {
    const user = userEvent.setup()
    renderApp()
    await todayButton()
    await user.click(screen.getByRole('button', { name: 'Previous month' }))
    expect(screen.getByRole('heading', { name: 'October 2026' })).toBeInTheDocument()
    await screen.findByRole('button', { name: /October 1, completed/ })
    expect(fetchMock).toHaveBeenLastCalledWith(expect.stringMatching(/calendar\/2026-10$/), expect.anything())
  })

  it('says so when the month has no stories', async () => {
    fetchMock.mockResolvedValue(Response.json([]))
    renderApp()
    expect(await screen.findByRole('heading', { name: 'No stories in November 2026' })).toBeInTheDocument()
  })

  it('offers a retry when the month fails to load', async () => {
    fetchMock.mockResolvedValueOnce(new Response('Unavailable', { status: 503 }))
    const user = userEvent.setup()
    renderApp()
    expect(await screen.findByRole('heading', { name: "Couldn't load this month's stories" })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await todayButton()).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('heading', { name: /Couldn't load/ })).not.toBeInTheDocument())
  })
})
