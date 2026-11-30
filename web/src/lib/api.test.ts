import { fetchAuthSession } from 'aws-amplify/auth'
import { ApiError, apiRequest } from './api'

vi.mock('aws-amplify/auth', () => ({ fetchAuthSession: vi.fn() }))

beforeEach(() => {
  vi.mocked(fetchAuthSession).mockResolvedValue({ tokens: { idToken: { toString: () => 'id-token' } } } as never)
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('apiRequest', () => {
  it('sends the ID token to the configured API and returns the JSON body', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ ok: true }))
    await expect(apiRequest('/api/v1/thing')).resolves.toEqual({ ok: true })
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.test/prod/api/v1/thing',
      expect.objectContaining({ method: 'GET', headers: { Authorization: 'id-token' } }),
    )
  })

  it('sends a JSON body for POST requests', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({}))
    await apiRequest('api/v1/daily/chat/initialize', { method: 'POST', body: { date: '2026-11-22' } })
    expect(fetchMock).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        method: 'POST',
        headers: { Authorization: 'id-token', 'Content-Type': 'application/json' },
        body: '{"date":"2026-11-22"}',
      }),
    )
  })

  it('reports the status of a failed response', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('nope', { status: 503 }))
    await expect(apiRequest('x')).rejects.toMatchObject({ name: 'ApiError', status: 503 })
  })

  it('fails without calling the API when there is no session', async () => {
    vi.mocked(fetchAuthSession).mockResolvedValue({ tokens: undefined } as never)
    const fetchMock = vi.spyOn(globalThis, 'fetch')
    await expect(apiRequest('x')).rejects.toBeInstanceOf(ApiError)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('turns a network failure into a readable error', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(apiRequest('x')).rejects.toThrow("Couldn't reach the server. Check your connection.")
  })
})
