import { createFileRoute, redirect } from '@tanstack/react-router'
import { EpisodePage } from '@/features/episode/episode-page'

type EpisodeSearch = {
  /** The session to resume from its history. Without one, the story starts afresh. */
  session?: string
}

export const Route = createFileRoute('/_authenticated/story/$date')({
  validateSearch: (search: Record<string, unknown>): EpisodeSearch =>
    typeof search.session === 'string' && search.session ? { session: search.session } : {},
  beforeLoad: ({ params }) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(params.date)) throw redirect({ to: '/' })
  },
  component: EpisodePage,
})
