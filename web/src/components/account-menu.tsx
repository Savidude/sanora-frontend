import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { LogOut, UserRound } from 'lucide-react'
import { useState } from 'react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { forgetOpenedWords } from '@/features/episode/opened-words'
import { forgetSavedSessions } from '@/features/episode/saved-sessions'
import { forgetXp } from '@/features/xp/api'
import { forgetCelebratedLevel } from '@/features/xp/level-up'
import { signOut } from '@/lib/auth'

export function AccountMenu({ name }: { name: string }) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const [signingOut, setSigningOut] = useState(false)

  async function handleSignOut() {
    setSigningOut(true)
    try {
      forgetSavedSessions()
      forgetOpenedWords()
      await signOut()
    } finally {
      await router.navigate({ to: '/sign-in' })
      // Once the calendar is gone, so it doesn't note this learner's level again.
      forgetXp(queryClient)
      forgetCelebratedLevel()
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account"
        className="flex size-11 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-primary-container/30"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-primary text-on-primary">
          <UserRound className="size-[18px]" aria-hidden />
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>
          <span className="block text-label-sm text-text-muted">Signed in as</span>
          <span className="block truncate text-text-headline">{name}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={signingOut}
          onSelect={(event) => {
            event.preventDefault()
            void handleSignOut()
          }}
        >
          <LogOut aria-hidden />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
