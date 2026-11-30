import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fetchAuthSession, getCurrentUser, signIn } from 'aws-amplify/auth'
import { renderApp as renderAppAt } from '@/test/app'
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

const signedOut = Object.assign(new Error('not signed in'), { name: 'UserUnAuthenticatedException' })

const renderApp = (path = '/sign-in') => renderAppAt(path)

async function fillAndSubmit(username: string, password: string) {
  const user = userEvent.setup()
  await user.type(await screen.findByLabelText(/Username or Email/), username)
  await user.type(screen.getByLabelText(/^Password/), password)
  await user.click(screen.getByRole('button', { name: /Sign In to Continue/ }))
  return user
}

beforeEach(() => {
  vi.mocked(getCurrentUser).mockReset().mockRejectedValue(signedOut)
  vi.mocked(signIn).mockReset()
  localStorage.clear()
  vi.mocked(fetchAuthSession).mockResolvedValue({ tokens: { idToken: { toString: () => 'id-token' } } } as never)
  mockCalendarApi('2026-11-24')
})

describe('SignInPage', () => {
  it('toggles password visibility', async () => {
    const user = userEvent.setup()
    renderApp()
    const password = await screen.findByLabelText(/^Password/)

    await user.click(screen.getByRole('button', { name: 'Show password' }))
    expect(password).toHaveAttribute('type', 'text')

    await user.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(password).toHaveAttribute('type', 'password')
  })

  it('asks for both fields before calling Cognito', async () => {
    const user = userEvent.setup()
    renderApp()
    await user.click(await screen.findByRole('button', { name: /Sign In to Continue/ }))

    expect(screen.getByText('Enter your username or email.')).toBeInTheDocument()
    expect(screen.getByText('Enter your password.')).toBeInTheDocument()
    expect(screen.getByLabelText(/Username or Email/)).toHaveFocus()
    expect(signIn).not.toHaveBeenCalled()
  })

  it('shows an error for a wrong password', async () => {
    vi.mocked(signIn).mockRejectedValue(
      Object.assign(new Error('Incorrect username or password.'), { name: 'NotAuthorizedException' }),
    )
    renderApp()
    await fillAndSubmit('elena', 'wrong-password')

    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect username or password.')
    expect(signIn).toHaveBeenCalledWith({ username: 'elena', password: 'wrong-password' })
  })

  it('explains sign-in steps the app does not support yet', async () => {
    vi.mocked(signIn).mockResolvedValue({
      isSignedIn: false,
      nextStep: { signInStep: 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED' },
    })
    renderApp()
    await fillAndSubmit('elena', 'Temp1234')

    expect(await screen.findByRole('alert')).toHaveTextContent(/needs a new password/)
  })

  it('signs in and returns to the page that required it', async () => {
    vi.mocked(signIn).mockImplementation(async () => {
      vi.mocked(getCurrentUser).mockResolvedValue({
        username: 'abc-123',
        userId: 'abc-123',
        signInDetails: { loginId: 'elena' },
      })
      return { isSignedIn: true, nextStep: { signInStep: 'DONE' } }
    })
    const router = renderApp('/')

    // The guarded home route sends signed-out users to sign in first.
    await screen.findByRole('heading', { name: 'Welcome to Sanora' })
    expect(router.state.location.pathname).toBe('/sign-in')

    await fillAndSubmit('  elena ', 'Correct1')

    expect(await screen.findByRole('heading', { name: 'Daily Story Selection' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
    expect(signIn).toHaveBeenCalledWith({ username: 'elena', password: 'Correct1' })
  })
})
