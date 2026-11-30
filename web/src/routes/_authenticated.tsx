import { createFileRoute, Outlet, redirect } from '@tanstack/react-router'
import { isSignedIn } from '@/lib/auth'

// Every route under _authenticated/ needs a signed-in user.
export const Route = createFileRoute('/_authenticated')({
  beforeLoad: async ({ location }) => {
    if (!(await isSignedIn())) {
      throw redirect({ to: '/sign-in', search: { redirect: location.href } })
    }
  },
  component: Outlet,
})
