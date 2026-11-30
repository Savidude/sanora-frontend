import { fetchAuthSession } from 'aws-amplify/auth'

/** Story turns can take several seconds; give every request plenty of room. */
const DEFAULT_TIMEOUT_MS = 30_000

export class ApiError extends Error {
  readonly status: number | null

  constructor(message: string, status: number | null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

function apiUrl(path: string) {
  const base = import.meta.env.VITE_API_BASE_URL
  if (!base) {
    throw new ApiError('Missing API config. Set VITE_API_BASE_URL (see web/.env.example).', null)
  }
  return `${base.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`
}

/**
 * The API's Cognito authorizer wants the ID token, not the access token.
 * `fetchAuthSession()` refreshes it first if it has expired.
 */
async function idToken() {
  const { tokens } = await fetchAuthSession()
  const token = tokens?.idToken?.toString()
  if (!token) throw new ApiError('You are signed out. Sign in again to continue.', 401)
  return token
}

type RequestOptions = {
  method?: 'GET' | 'POST'
  body?: unknown
  signal?: AbortSignal
  timeoutMs?: number
}

export async function apiRequest<T>(path: string, { method = 'GET', body, signal, timeoutMs = DEFAULT_TIMEOUT_MS }: RequestOptions = {}): Promise<T> {
  const timeout = AbortSignal.timeout(timeoutMs)
  let response: Response
  try {
    response = await fetch(apiUrl(path), {
      method,
      headers: {
        Authorization: await idToken(),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
  } catch (error) {
    if (error instanceof ApiError) throw error
    if (timeout.aborted) throw new ApiError('The server took too long to respond.', null)
    if (signal?.aborted) throw error
    throw new ApiError("Couldn't reach the server. Check your connection.", null)
  }

  if (response.status === 504) {
    // API Gateway gave up waiting for the Lambda, which may still be working.
    throw new ApiError('The server took too long to respond.', 504)
  }
  if (!response.ok) {
    throw new ApiError(`Request failed (${response.status}).`, response.status)
  }
  return (await response.json()) as T
}
