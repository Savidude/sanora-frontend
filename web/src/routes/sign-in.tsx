import { createFileRoute, redirect } from '@tanstack/react-router'
import { SignInPage } from '@/features/auth/sign-in-page'
import { isSignedIn } from '@/lib/auth'

type SignInSearch = { redirect?: string }

// Only follow same-origin paths, so ?redirect= can't send users to another site.
function safeRedirect(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return undefined
  return value
}

export const Route = createFileRoute('/sign-in')({
  validateSearch: (search: Record<string, unknown>): SignInSearch => ({
    redirect: safeRedirect(search.redirect),
  }),
  beforeLoad: async ({ search }) => {
    if (await isSignedIn()) {
      throw redirect({ href: search.redirect ?? '/' })
    }
  },
  component: SignInPage,
})
