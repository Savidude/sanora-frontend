# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project status

This repository is being rebuilt from scratch. The previous frontend was deleted on the `v2` branch, so ignore its files in git history. The app lives in `web/`. So far: username/password sign-in through Cognito, the calendar home screen at `/` (guarded, sign-out in the account menu), and the Story Preview popup (a sheet over the calendar, held in component state) for not-started, in-progress and completed stories. The calendar loads its stories from `GET /api/v1/daily/select/calendar/{month}` with TanStack Query (`features/calendar/api.ts`); `lib/api.ts` adds the ID token. Until the API returns them, `api.ts` fills in a placeholder cover image, level "A1 Beginner", and a duration of one minute per story state. Episode number and English subtitle are optional in `CalendarStory` and hidden when missing. The episode screen (`/story/$date`, `features/episode/`) follows `Active Episode - Compact Gloss Vocabulary` and opens from the preview's Start/Continue/Replay button. Start and Replay call `POST /api/v1/daily/chat/initialize` with `{ date }`, and the returned `session_id` is kept for `continue` and remembered in localStorage per date (`saved-sessions.ts`, cleared on sign-out). Continue (a story with status `active`) opens `/story/$date?session=…` with the calendar's `session_id` if the API sends one, else the remembered one, and rebuilds the conversation from `GET /api/v1/daily/chat/history?session_id=…` (`episodeFromHistory`); with no known session it starts afresh, and a failed history load offers "Start from the beginning". Each turn is two calls, run by `use-turn.ts`: `POST /api/v1/daily/chat/continue` with `{ session_id, message }` returns only the review (`response_review`, shown as the feedback card: `correct` green, `minor` amber, `incorrect` red), then `POST /api/v1/daily/chat/advance` with `{ session_id }` returns the next scene, or the ending once `story_complete` is true. `advance` repeats the review, which is used only if the turn has none. `continue` is never resent for the same reply. A failed `continue` asks `advance` (it succeeds only if the reply was reviewed) or returns the reply to the box; a 409 on `continue` catches the story up from history; `advance` is retried once, then offered as Retry, and a 409 on it reloads history. After a story starts, its session goes into the URL, so a reload resumes it from history; history ending with the learner's message calls `advance` to finish that turn. Explanations use light markdown: `backticks` for Finnish words, `**bold**` for the correct form. `continue` and the history also return the learner message's `message_id` (null or missing on old sessions, which then can't be clarified). Each review has a small "Ask about this feedback" icon in its card header, left of the collapse chevron (`feedback-card.tsx`), that opens the clarification popup (`clarify-sheet.tsx`, `Active Episode - Clarification Chat Popup`): `POST /api/v1/daily/chat/clarify` with `{ session_id, message_id, question }` (1–2000 characters) returns an `answer` in Markdown (headings, lists, `---`, italics, code; LaTeX arrows become →), rendered by the in-repo `markdown.tsx` (no Markdown library, never raw HTML). It is independent of the turn, so it works while `advance` is loading and for older reviews. `use-clarifications.ts` keeps the questions and answers in memory by `message_id` (not persisted; every question is a separate request, the backend remembers none). One question per message is in flight; a 409 disables that message's icon, and a 502/503 keeps the question in the box. The API's shapes are in `samples/openapi.json` and mirrored in `features/episode/types.ts`. The tutor's `message` follows every word or phrase with its English in `[[ ]]`, and hard ones also with a gloss in brackets: `istuutuu[[sits down]](sits down) ja[[and]]`. `prompt-text.ts` parses that (the text since the previous marker is the phrase) and splits off the final sentence as the question. Glossed words show their gloss underneath with a dotted blue underline; the rest have a thin solid underline and reveal their `[[ ]]` English when tapped. Messages without `[[ ]]` fall back to guessing how many words each bracketed gloss covers. The prologue card shows the calendar story's `scenario`. Scenes can be listened to: `initialize`, `advance` and the history give each tutor message a `message_id` (missing on older sessions, which then have no listen button), kept as `StoryPrompt.messageId`. The scene card's header has a round listen button (`prompt-card.tsx`, DESIGN.md's "Audio Replay Trigger") and, while that scene is playing or paused, a `1×`/`0.75×` speed pill. `use-narration.ts` shares one `Audio` element so only one scene plays at a time, asks `GET /api/v1/daily/chat/audio` (`fetchNarration`) and, while the answer is `pending` (the backend makes the audio in the background, about 20 seconds), asks again every 2 seconds for up to a minute. It plays a silent clip within the tap so iOS allows the real audio later, keeps links by message until they expire, and stops when a new turn arrives or the page closes. Tests stub `HTMLMediaElement.play`/`pause` in `test/setup.ts`, and `mockStoryApi` takes an `audio` handler. Local setup needs `web/.env.local` with the Cognito IDs and `VITE_API_BASE_URL` (see `web/.env.example` and `web/README.md`).

## Commands (run in `web/`)

- `npm run dev`: dev server on http://localhost:5173
- `npm run build`: type-check (`tsc -b`) and production build
- `npm test`: Vitest (watch mode; `npx vitest run` for a single run)
- `npm run lint`: oxlint

Routes are file-based (`web/src/routes/`). The TanStack Router Vite plugin regenerates `src/routeTree.gen.ts`, which is committed so `tsc -b` works on a fresh clone. After adding a route, run `npm run dev` or `npx vite build` once before `tsc`.

## Deployment

Hosted on AWS Amplify Hosting, created by a CDK stack in a separate project. `amplify.yml` at the repo root builds the `web/` app (monorepo `appRoot: web`) and publishes `web/dist`. The Amplify app needs the `VITE_COGNITO_USER_POOL_ID`, `VITE_COGNITO_USER_POOL_CLIENT_ID` and `VITE_API_BASE_URL` environment variables, `AMPLIFY_MONOREPO_APP_ROOT=web`, and an SPA rewrite rule (non-file paths → `/index.html`, status 200) so TanStack Router deep links and reloads work.

## Code layout

- `web/src/index.css`: the Tailwind `@theme` built from DESIGN.md. Tailwind's default colours, type scale, radii and shadows are cleared, so only design tokens work (`rounded` = 0.5rem, `rounded-lg` = 1rem, `shadow-layer-1/2/3`).
- `web/src/components/ui/`: shadcn-style primitives styled with the tokens. shadcn's CSS-variable theme is not used, so components pulled in with `npx shadcn add` need restyling with our tokens.
- `web/src/lib/auth.ts`: everything that touches Amplify Auth: config from `VITE_COGNITO_*` env vars, sign-in, Cognito error → message mapping, and "Remember me" (tokens in localStorage when checked, sessionStorage otherwise).
- Routes under `web/src/routes/_authenticated/` require a signed-in user; the layout's `beforeLoad` redirects to `/sign-in?redirect=…`.
- `web/src/lib/utils.ts`: `cn()`, with tailwind-merge taught the custom `text-*` sizes. Add new size or shadow tokens there too.
- `web/src/features/<feature>/`: screens and their parts.

## What the app is

A mobile-first web app for learning Finnish through role-play. The user plays the main character in an interactive story and replies to the tutor turn by turn. Every day of the month has its own story.

Screen flow (designs in the Google Stitch project **"Finnish Roleplay Language Tutor"**, reachable through the Stitch MCP):
1. `Sign In - Story Studio`
2. `Daily Story Selection - Calendar View` (home): pick any day's story from the month
3. `Daily Story Selection - Story Preview`, including the `(In Progress)` and `(Completed)` variants
4. `Active Episode - Compact Gloss Vocabulary`: the story play-through
5. `Active Episode - Clarification Chat Popup`

The Stitch project's own theme settings (dark, green/amber) are out of date. [DESIGN.md](DESIGN.md) (light, white and cobalt, Plus Jakarta Sans only) is the design system to follow. Use the Stitch screens for layout and content, not for colours or fonts.

## Chosen stack

React + TypeScript + Vite as a client-only single-page app (no server rendering) · Tailwind CSS v4 · shadcn/ui on Radix · TanStack Router · TanStack Query · Amplify Auth (`aws-amplify/auth` only) · Motion · `vite-plugin-pwa` · Vitest + Testing Library + Playwright · static hosting on AWS.

Conventions that follow from the design:
- Define the colours, typography, radii and spacing from DESIGN.md's front matter once, as the Tailwind v4 `@theme`, and use those token names (`bg-surface-subtle`, `text-story-narrative`, …). Don't hard-code hex values in components.
- The sign-in screen is custom-built from the design. Don't use Amplify's `<Authenticator>` component.

## Backend contract

The backend is the sibling repository `../sanora`: API Gateway (REST) → Lambda → Bedrock AgentCore agents. The API is defined in `../sanora/deployment-stacks/stack_agent_messaging/agent_messaging_stack.py`; read the messaging Lambda in that repo for request and response shapes.

- **Auth:** API Gateway uses a `CognitoUserPoolsAuthorizer` with no OAuth scopes, so send the Cognito **ID token** (not the access token) in the `Authorization` header. Get it from `fetchAuthSession()` before each request; that call also refreshes expired tokens.
- **Endpoints** (all require auth):
  - `GET  /api/v1/daily/select/calendar/{month}`: the month's stories for the calendar
  - `POST /api/v1/daily/chat/initialize`: start a day's story
  - `POST /api/v1/daily/chat/continue`: send the learner's turn and get the tutor's reply
  - `POST /api/v1/daily/chat/clarify`: answer a question about the review of one message
  - `GET  /api/v1/daily/chat/audio?session_id=…&message_id=…`: the narration of one tutor message (`ready` with a temporary MP3 link, `pending`, or `unavailable`)
- **Story turns are not streamed.** Each reply arrives whole and AI replies can take several seconds, so show a typing state and use a generous timeout. Never retry `continue` automatically, because a duplicate request would send the learner's turn twice.
- **Config:** the user pool ID, app client ID and API base URL are published to SSM by the backend stacks. Pass them to the frontend as build-time environment variables. Don't read SSM from the browser.
- CORS allows all origins with API Gateway's default headers.
