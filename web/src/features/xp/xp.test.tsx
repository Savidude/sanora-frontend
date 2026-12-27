import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fetchAuthSession, getCurrentUser } from 'aws-amplify/auth'
import type { DailyHistoryResponse, DailyTutorResponse } from '@/features/episode/types'
import { renderApp } from '@/test/app'
import { continueMistakeResponse, historyResponse, initializeResponse, mockStoryApi } from '@/test/episode-api'
import type { XpAward, XpTotal } from './types'

vi.mock('aws-amplify/auth', () => ({
  fetchAuthSession: vi.fn(),
  getCurrentUser: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
}))
vi.mock('aws-amplify/auth/cognito', () => ({
  cognitoUserPoolsTokenProvider: { setKeyValueStorage: vi.fn() },
}))

const CELEBRATED = 'sanora.celebrated-level'
const LEVEL_4: XpTotal = { total: 385, level: { number: 4, xp_into_level: 85, xp_for_next_level: 200 } }
const LEVEL_5: XpTotal = { total: 510, level: { number: 5, xp_into_level: 10, xp_for_next_level: 250 } }

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 24, 12))
  vi.mocked(getCurrentUser).mockResolvedValue({ username: 'learner', userId: 'u1', signInDetails: { loginId: 'learner@example.com' } })
  vi.mocked(fetchAuthSession).mockResolvedValue({ tokens: { idToken: { toString: () => 'id-token' } } } as never)
  localStorage.clear()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const award = (after: XpTotal, earned: number, leveled_up = false): XpAward => ({ ...after, earned, leveled_up })
const ending = (xp: XpAward | null): DailyTutorResponse => ({
  ...continueMistakeResponse,
  message: 'Tarina päättyy.',
  hints: [],
  current_story_state: 63,
  story_complete: true,
  xp,
})
const levelButton = (name: RegExp) => screen.findByRole('button', { name })

async function sendReply(text = 'Soudan lähemmäs saari') {
  const user = userEvent.setup()
  await screen.findByRole('article', { name: 'Scene 1' })
  await user.type(screen.getByRole('textbox', { name: 'Your reply in Finnish' }), text)
  await user.click(screen.getByRole('button', { name: /Send/ }))
}

/** Plays a one-reply story to its end; the server's total becomes `after`. */
async function finishStory(before: XpTotal, after: XpTotal, earned: number, leveledUp: boolean) {
  let total = before
  mockStoryApi('2026-11-24', {
    xp: () => Response.json(total),
    advance: () => {
      total = after
      return Response.json(ending(award(after, earned, leveledUp)))
    },
  })
  const router = renderApp('/story/2026-11-24')
  await sendReply()
  await screen.findByRole('heading', { name: 'Story complete' })
  return router
}

describe('level on the calendar', () => {
  it('shows the level in the header, its details, and how XP is earned', async () => {
    mockStoryApi('2026-11-24', { xp: () => Response.json(LEVEL_4) })
    const user = userEvent.setup()
    renderApp()
    await user.click(await levelButton(/Level 4, 85 of 200 XP/))

    const sheet = await screen.findByRole('dialog', { name: 'Your level' })
    expect(sheet).toHaveTextContent('115 XP to go')
    expect(sheet).toHaveTextContent('85 of 200 XP to level 5')
    expect(sheet).toHaveTextContent('385 XP in total')
    expect(screen.queryByText('Longer replies')).not.toBeInTheDocument()

    await user.click(within(sheet).getByRole('button', { name: 'How you earn XP' }))
    expect(await screen.findByRole('dialog', { name: 'How you earn XP' })).toHaveTextContent('Longer replies')

    // Escape closes the explanation first, then the sheet.
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByText('Longer replies')).not.toBeInTheDocument())
    expect(screen.getByRole('dialog', { name: 'Your level' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('leaves the level out when it cannot be loaded', async () => {
    mockStoryApi('2026-11-24')
    renderApp()
    expect(await screen.findByText("Today's Mission")).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Level/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Account' })).toBeInTheDocument()
  })

  it('takes the first level this browser sees as it is', async () => {
    mockStoryApi('2026-11-24', { xp: () => Response.json(LEVEL_4) })
    renderApp()
    await levelButton(/Level 4/)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(localStorage.getItem(CELEBRATED)).toBe('4')
  })

  it('celebrates a level reached in a story that was left halfway, until it is dismissed', async () => {
    localStorage.setItem(CELEBRATED, '4')
    mockStoryApi('2026-11-24', { xp: () => Response.json(LEVEL_5) })
    const user = userEvent.setup()
    renderApp()

    const popup = await screen.findByRole('dialog', { name: 'You reached level 5' })
    expect(popup).toHaveTextContent('240 XP to level 6')
    expect(localStorage.getItem(CELEBRATED)).toBe('4')
    await user.click(within(popup).getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(localStorage.getItem(CELEBRATED)).toBe('5')
  })

  it("forgets the level on sign-out, so the next learner isn't congratulated on it", async () => {
    mockStoryApi('2026-11-24', { xp: () => Response.json(LEVEL_4) })
    const user = userEvent.setup()
    const router = renderApp()
    await levelButton(/Level 4/)
    vi.mocked(getCurrentUser).mockRejectedValue(new Error('signed out'))
    await user.click(screen.getByRole('button', { name: 'Account' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Sign out' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/sign-in'))
    await waitFor(() => expect(localStorage.getItem(CELEBRATED)).toBeNull())
  })
})

describe('XP in a story', () => {
  it('shows what a reply earned over the reply box, then takes it away', async () => {
    mockStoryApi('2026-11-24', {
      xp: () => Response.json(LEVEL_4),
      turn: { ...continueMistakeResponse, xp: award(LEVEL_4, 8) },
    })
    renderApp('/story/2026-11-24')
    await sendReply()

    expect(await screen.findByText('+8 XP')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText('+8 XP')).not.toBeInTheDocument(), { timeout: 3500 })
  })

  it.each([
    ['a reply earned nothing', award(LEVEL_4, 0)],
    ['awarding failed', null],
  ])('says nothing when %s', async (_, xp) => {
    mockStoryApi('2026-11-24', { turn: { ...continueMistakeResponse, xp } })
    renderApp('/story/2026-11-24')
    await sendReply()
    expect(await screen.findByRole('article', { name: 'Scene 2' })).toBeInTheDocument()
    expect(screen.queryByText(/\+\d+ XP/)).not.toBeInTheDocument()
  })
})

describe('XP at the end of a story', () => {
  it('shows what the story earned and the progress to the next level', async () => {
    const after = { total: 435, level: { number: 4, xp_into_level: 135, xp_for_next_level: 200 } }
    await finishStory(LEVEL_4, after, 50, false)

    expect(screen.getByText('Earned in this story')).toBeInTheDocument()
    expect(screen.getByText('+50 XP')).toBeInTheDocument()
    expect(await screen.findByText('65 XP to level 5')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Progress to level 5' })).toHaveAttribute('aria-valuenow', '135')
    expect(screen.queryByText(/You reached level/)).not.toBeInTheDocument()
  })

  it('announces a level-up on the card, then once more back on the calendar', async () => {
    await finishStory({ total: 460, level: { number: 4, xp_into_level: 160, xp_for_next_level: 200 } }, LEVEL_5, 50, true)
    const user = userEvent.setup()

    expect(await screen.findByText('You reached level 5')).toBeInTheDocument()
    expect(screen.getByText('+50 XP in this story')).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Back to Calendar' }))
    const popup = await screen.findByRole('dialog', { name: 'You reached level 5' })
    await user.click(within(popup).getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await levelButton(/Level 5, 10 of 250 XP/)).toBeInTheDocument()
  })

  it('adds up the XP in the history of a story played before, without the current level', async () => {
    const [scene, reply, next] = historyResponse.messages
    const last = next as Extract<typeof next, { role: 'tutor' }>
    const history: DailyHistoryResponse = {
      session_id: initializeResponse.session_id,
      messages: [
        scene,
        reply,
        { ...last, xp_earned: 8, reading_xp: 6 },
        reply,
        { ...last, xp_earned: 5, tutor_response: { ...last.tutor_response, story_complete: true } },
      ],
    }
    mockStoryApi('2026-11-24', { xp: () => Response.json(LEVEL_4), history: () => Response.json(history) })
    renderApp(`/story/2026-11-16?session=${history.session_id}`)

    expect(await screen.findByText('+19 XP')).toBeInTheDocument()
    expect(screen.queryByRole('progressbar', { name: /Progress to level/ })).not.toBeInTheDocument()
  })

  it('looks as it did before for a story from before XP existed', async () => {
    mockStoryApi('2026-11-24', { turn: ending(null) })
    renderApp('/story/2026-11-24')
    await sendReply()
    expect(await screen.findByRole('heading', { name: 'Story complete' })).toBeInTheDocument()
    expect(screen.queryByText(/XP/)).not.toBeInTheDocument()
  })
})
