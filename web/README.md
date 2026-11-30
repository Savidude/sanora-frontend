# Sanora web app

A mobile-first web app for learning Finnish through role-play stories. It is built with React, TypeScript and Vite.

So far you can sign in with a Cognito username (or email) and password. After signing in you land on the story calendar, which loads the month's stories from the messaging API, and can open a preview of any story up to today.

## Prerequisites

- Node.js 20.19+ or 22.12+ (required by Vite 8)
- npm
- A user in the Sanora Cognito user pool, to sign in with

## Start the frontend

1. Install dependencies:

   ```bash
   cd web
   npm install
   ```

2. Create `web/.env.local` with the Cognito user pool settings and the API URL. Copy [.env.example](.env.example) and fill in the values. The backend stacks publish them to SSM, so if you have AWS access you can read them with:

   ```bash
   aws ssm get-parameters --region eu-central-1 \
     --names /sanora/cognito/user_pool_id /sanora/cognito/user_pool_client_id /sanora/apigw/messaging_service_url \
     --query 'Parameters[].[Name,Value]' --output text
   ```

   `.env.local` is git-ignored. These values aren't secrets, but keep them out of commits anyway.

3. Start the dev server:

   ```bash
   npm run dev
   ```

4. Open http://localhost:5173. If you aren't signed in, you're sent to `/sign-in`.

If the page stays blank, check the browser console. A "Missing Cognito config" error means `.env.local` is missing or incomplete. If the calendar says "Couldn't load this month's stories" with "Missing API config", `VITE_API_BASE_URL` is missing. Restart `npm run dev` after editing `.env.local`.

## Other commands

| Command | What it does |
| --- | --- |
| `npm run build` | Type-checks, then builds for production into `dist/` |
| `npm run preview` | Serves the production build locally |
| `npm test` | Runs the tests in watch mode (`npx vitest run` runs them once) |
| `npm run lint` | Lints with oxlint |
