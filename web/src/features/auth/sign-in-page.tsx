import { useRouter, useSearch } from '@tanstack/react-router'
import { ArrowRight, CircleAlert, Eye, EyeOff, Languages, LoaderCircle, Lock, User } from 'lucide-react'
import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { AppHeader } from '@/components/app-header'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  isAlreadySignedInError,
  signInErrorMessage,
  signInWithPassword,
  unsupportedStepMessage,
} from '@/lib/auth'
import { AppleIcon, GoogleIcon } from './social-icons'

function FieldLabel({ htmlFor, children, finnish }: { htmlFor: string; children: ReactNode; finnish: string }) {
  return (
    <Label htmlFor={htmlFor} className="flex items-center justify-between">
      <span>{children}</span>
      <span lang="fi" className="text-label-sm font-normal text-text-muted">
        {finnish}
      </span>
    </Label>
  )
}

function FieldError({ id, children }: { id: string; children?: string }) {
  if (!children) return null
  return (
    <p id={id} className="text-label-md font-medium text-error-base">
      {children}
    </p>
  )
}

type FieldErrors = { username?: string; password?: string }

export function SignInPage() {
  const ids = {
    username: useId(),
    usernameError: useId(),
    password: useId(),
    passwordError: useId(),
    remember: useId(),
  }
  const usernameRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const router = useRouter()
  const search = useSearch({ from: '/sign-in' })

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  function goToApp() {
    return router.navigate({ href: search.redirect ?? '/', replace: true })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    const errors: FieldErrors = {
      username: username.trim() ? undefined : 'Enter your username or email.',
      password: password ? undefined : 'Enter your password.',
    }
    setFieldErrors(errors)
    setFormError(null)
    if (errors.username) return usernameRef.current?.focus()
    if (errors.password) return passwordRef.current?.focus()

    setPending(true)
    try {
      const { isSignedIn, nextStep } = await signInWithPassword({ username, password, rememberMe })
      if (isSignedIn) return await goToApp()
      setFormError(unsupportedStepMessage(nextStep.signInStep))
    } catch (error) {
      if (isAlreadySignedInError(error)) return await goToApp()
      setFormError(signInErrorMessage(error))
    }
    setPending(false)
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader />

      <main className="flex flex-1 flex-col px-margin-mobile pt-[calc(4rem+env(safe-area-inset-top))] pb-space-xl">
        <section className="flex flex-col items-center pt-space-lg pb-space-md text-center">
          <h1 className="mt-space-xs text-display-lg-mobile text-text-headline sm:text-display-lg">
            Welcome to Sanora
          </h1>
          <p className="mt-1 max-w-xs text-body-md text-text-muted">
            Immerse yourself in daily Finnish stories and spoken dialogues.
          </p>
          <p className="mt-space-sm inline-flex items-center gap-space-xs rounded-full bg-container-blue-subtle px-space-sm py-0.5 text-primary">
            <Languages className="size-3.5" aria-hidden />
            <span lang="fi" className="text-bilingual-subtext">
              “Tervetuloa takaisin!”
            </span>
          </p>
        </section>

        <form
          onSubmit={handleSubmit}
          noValidate
          aria-busy={pending}
          className="mx-auto mt-space-xs flex w-full max-w-sm flex-col gap-space-md rounded-lg border border-border-subtle bg-surface-pure p-space-lg shadow-layer-1"
        >
          {formError && (
            <div
              role="alert"
              className="flex items-start gap-space-sm rounded border border-error-base/20 bg-error-container px-space-md py-space-sm text-body-md text-on-error-container"
            >
              <CircleAlert className="mt-0.5 size-4 shrink-0 text-error-base" aria-hidden />
              <span>{formError}</span>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <FieldLabel htmlFor={ids.username} finnish="Käyttäjätunnus">
              Username or Email
            </FieldLabel>
            <div className="relative">
              <User
                className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-text-muted"
                aria-hidden
              />
              <Input
                ref={usernameRef}
                id={ids.username}
                name="username"
                value={username}
                onChange={(event) => {
                  setUsername(event.target.value)
                  setFieldErrors((errors) => ({ ...errors, username: undefined }))
                }}
                aria-invalid={!!fieldErrors.username}
                aria-describedby={fieldErrors.username ? ids.usernameError : undefined}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="e.g. elena_nordic"
                className="pl-10"
              />
            </div>
            <FieldError id={ids.usernameError}>{fieldErrors.username}</FieldError>
          </div>

          <div className="flex flex-col gap-1.5">
            <FieldLabel htmlFor={ids.password} finnish="Salasana">
              Password
            </FieldLabel>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-text-muted"
                aria-hidden
              />
              <Input
                ref={passwordRef}
                id={ids.password}
                name="password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value)
                  setFieldErrors((errors) => ({ ...errors, password: undefined }))
                }}
                aria-invalid={!!fieldErrors.password}
                aria-describedby={fieldErrors.password ? ids.passwordError : undefined}
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="••••••••••••"
                className="pr-11 pl-10 tracking-wider"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setShowPassword((shown) => !shown)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                className="absolute top-1/2 right-1.5 -translate-y-1/2 text-text-muted hover:bg-surface-muted hover:text-text-headline active:scale-100"
              >
                {showPassword ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
              </Button>
            </div>
            <FieldError id={ids.passwordError}>{fieldErrors.password}</FieldError>
          </div>

          <div className="flex items-center justify-between pt-0.5">
            <div className="group flex items-center gap-space-sm">
              <Checkbox
                id={ids.remember}
                name="remember"
                checked={rememberMe}
                onCheckedChange={(checked) => setRememberMe(checked === true)}
              />
              <label
                htmlFor={ids.remember}
                className="cursor-pointer text-body-md text-text-muted transition-colors select-none group-hover:text-text-headline"
              >
                Remember me
              </label>
            </div>
            <a
              href="#forgot-password"
              className="rounded-sm py-1 text-label-md text-secondary transition-colors outline-none hover:text-primary focus-visible:ring-3 focus-visible:ring-primary-container/30"
            >
              Forgot password?
            </a>
          </div>

          <Button type="submit" className="mt-1 w-full disabled:opacity-90" disabled={pending}>
            {pending ? (
              <>
                <LoaderCircle className="size-[18px] animate-spin" aria-hidden />
                Signing in…
              </>
            ) : (
              <>
                Sign In to Continue
                <ArrowRight className="size-[18px]" aria-hidden />
              </>
            )}
          </Button>

          <div className="relative my-1 flex items-center justify-center" role="separator">
            <div className="h-px w-full bg-border-subtle" />
            <span className="absolute bg-surface-pure px-space-sm text-label-sm text-text-muted">
              or continue with
            </span>
          </div>

          <div className="grid grid-cols-2 gap-space-sm">
            <Button type="button" variant="secondary" size="sm" className="text-text-headline">
              <GoogleIcon className="size-4" />
              Google
            </Button>
            <Button type="button" variant="secondary" size="sm" className="text-text-headline">
              <AppleIcon className="size-4" />
              Apple
            </Button>
          </div>
        </form>

        <div className="mx-auto mt-space-lg flex w-full max-w-sm flex-col items-center gap-space-sm text-center">
          <p className="text-body-md text-text-muted">
            Don't have an account?
            <a
              href="#register"
              className="ml-1 text-label-md font-bold text-primary underline decoration-secondary underline-offset-4 transition-colors hover:text-secondary"
            >
              Sign up for free
            </a>
          </p>
          <p className="max-w-xs text-label-sm leading-relaxed text-outline">
            By logging in, you agree to our{' '}
            <a href="#terms" className="underline transition-colors hover:text-text-muted">
              Terms of Service
            </a>{' '}
            and{' '}
            <a href="#privacy" className="underline transition-colors hover:text-text-muted">
              Privacy Policy
            </a>
            .
          </p>
        </div>
      </main>

      <footer className="flex items-center justify-center px-gutter-mobile py-space-md pb-[calc(1rem+env(safe-area-inset-bottom))] text-center">
        <p className="flex items-center gap-space-sm text-label-sm text-text-muted">
          <Lock className="size-3.5 text-accent-electric" aria-hidden />
          Protected with end-to-end linguistic identity encryption
        </p>
      </footer>
    </div>
  )
}
