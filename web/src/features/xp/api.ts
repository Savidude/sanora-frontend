import { queryOptions, type QueryClient } from '@tanstack/react-query'
import { apiRequest } from '@/lib/api'
import type { XpAward, XpTotal } from './types'

const XP_KEY = ['xp']

/** `GET /api/v1/xp`. Always loaded again on arriving at a screen, showing the last known total meanwhile. */
export function xpQuery() {
  return queryOptions({
    queryKey: XP_KEY,
    queryFn: ({ signal }) => apiRequest<XpTotal>('api/v1/xp', { signal }),
    staleTime: 0,
  })
}

/** Shows a new award's total straight away, wherever XP is on screen. */
export async function showAward(queryClient: QueryClient, { total, level }: XpAward) {
  // A total requested before the award would otherwise replace the newer one.
  await queryClient.cancelQueries({ queryKey: XP_KEY })
  queryClient.setQueryData<XpTotal>(XP_KEY, { total, level })
}

/** On sign-out, so the next learner on this browser doesn't see this one's level. */
export function forgetXp(queryClient: QueryClient) {
  queryClient.removeQueries({ queryKey: XP_KEY })
}
