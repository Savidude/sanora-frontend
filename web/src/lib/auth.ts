import { Amplify } from 'aws-amplify'
import { getCurrentUser, signIn, signOut, type SignInOutput } from 'aws-amplify/auth'
import { cognitoUserPoolsTokenProvider } from 'aws-amplify/auth/cognito'
import { defaultStorage, sessionStorage } from 'aws-amplify/utils'

const REMEMBER_ME_KEY = 'sanora.auth.rememberMe'

/**
 * Configure Amplify Auth from build-time env vars. Call once, before the app
 * renders. The region is taken from the user pool ID.
 */
export function configureAuth() {
  const userPoolId = import.meta.env.VITE_COGNITO_USER_POOL_ID
  const userPoolClientId = import.meta.env.VITE_COGNITO_USER_POOL_CLIENT_ID
  if (!userPoolId || !userPoolClientId) {
    throw new Error(
      'Missing Cognito config. Set VITE_COGNITO_USER_POOL_ID and VITE_COGNITO_USER_POOL_CLIENT_ID (see web/.env.example).',
    )
  }

  Amplify.configure({ Auth: { Cognito: { userPoolId, userPoolClientId } } })
  applyTokenStorage(readRememberMe())
}

function readRememberMe() {
  return localStorage.getItem(REMEMBER_ME_KEY) === 'true'
}

/**
 * "Remember me" keeps tokens in localStorage so the session survives closing
 * the browser. Without it, tokens live in sessionStorage and end with the tab.
 */
function applyTokenStorage(rememberMe: boolean) {
  cognitoUserPoolsTokenProvider.setKeyValueStorage(rememberMe ? defaultStorage : sessionStorage)
}

export async function signInWithPassword(input: {
  username: string
  password: string
  rememberMe: boolean
}): Promise<SignInOutput> {
  // Only called while signed out, so switching token storage can't strand a session.
  localStorage.setItem(REMEMBER_ME_KEY, String(input.rememberMe))
  applyTokenStorage(input.rememberMe)
  return signIn({ username: input.username.trim(), password: input.password })
}

export { signOut }

export async function isSignedIn() {
  try {
    await getCurrentUser()
    return true
  } catch {
    return false
  }
}

export function getSignedInUser() {
  return getCurrentUser()
}

export function isAlreadySignedInError(error: unknown) {
  return error instanceof Error && error.name === 'UserAlreadyAuthenticatedException'
}

/** A user-facing message for a failed sign-in. */
export function signInErrorMessage(error: unknown): string {
  const name = error instanceof Error ? error.name : ''
  const message = error instanceof Error ? error.message : ''

  switch (name) {
    case 'NotAuthorizedException':
      if (/attempts exceeded/i.test(message)) return tooManyAttempts
      return 'Incorrect username or password.'
    // The app client doesn't hide unknown users; don't reveal which part was wrong.
    case 'UserNotFoundException':
      return 'Incorrect username or password.'
    case 'UserNotConfirmedException':
      return unconfirmed
    case 'PasswordResetRequiredException':
      return resetRequired
    case 'LimitExceededException':
    case 'TooManyRequestsException':
    case 'TooManyFailedAttemptsException':
      return tooManyAttempts
    case 'NetworkError':
      return "Couldn't reach the sign-in service. Check your connection and try again."
    default:
      return 'Something went wrong while signing in. Please try again.'
  }
}

/** A user-facing message when Cognito asks for a step the app doesn't support yet. */
export function unsupportedStepMessage(step: SignInOutput['nextStep']['signInStep']): string {
  switch (step) {
    case 'CONFIRM_SIGN_UP':
      return unconfirmed
    case 'RESET_PASSWORD':
      return resetRequired
    case 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED':
      return 'This account needs a new password before it can sign in, which the app doesn’t support yet.'
    default:
      return 'This account needs an extra sign-in step that the app doesn’t support yet.'
  }
}

const tooManyAttempts = 'Too many sign-in attempts. Wait a few minutes and try again.'
const unconfirmed = 'This account hasn’t been confirmed yet. Check your email for the confirmation link.'
const resetRequired = 'You need to reset your password before you can sign in.'
