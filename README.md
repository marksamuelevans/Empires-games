# Empires

Vite + React front end. One Netlify Function (`/api`) and Netlify Database (Postgres) for the backend.

- `server/game.ts` — the rules, as plain functions over one room object
- `netlify/functions/api.mts` — the endpoint; reads and writes rooms
- `netlify/database/migrations/` — the single `rooms` table, applied on deploy
- `src/` — the screens

## Run locally

    npm install
    npx netlify dev        # site + function + local database

`npm run dev` then `/?mock=home|lobby|host|reveal|play|done` shows any screen without a backend.

## Deploy

    npx netlify deploy --prod

or connect the repo in Netlify. The database is provisioned on first deploy because
`@netlify/database` is installed. No environment variables are needed.
