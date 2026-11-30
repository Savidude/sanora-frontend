import { QueryClient } from '@tanstack/react-query'
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router'
import { render } from '@testing-library/react'
import { createAppRouter } from '@/router'

/** Renders the whole app at `path`, with a query client that doesn't retry. */
export function renderApp(path = '/') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createAppRouter({ history: createMemoryHistory({ initialEntries: [path] }), queryClient })
  render(<RouterProvider router={router} />)
  return router
}
