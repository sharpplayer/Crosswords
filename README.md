# Crosswords

Starter project with a Spring Boot backend and a React frontend. Puzzle features are not implemented yet.

## Planned puzzle model

PostgreSQL is the chosen database for puzzle definitions, weekly appearances, accounts, subscriptions, sign-in tokens, and member progress. Puzzle image files will be served by the backend, with references stored in puzzle definitions.

The shared puzzle definition has a permanent ID, display name, type, and URL slug. Crossword, jigword, and word search definitions provide their own format-specific data. Player progress is stored separately from the definition.

A crossword definition contains its grid and clues. API responses are built for the current visitor: restricted clue text and solutions are not sent to users without access.

## Publishing and URLs

- A puzzle has a permanent identity-based URL, `/puzzles/{id}/{slug}`. The ID remains authoritative if its name or slug changes.
- A weekly appearance has a URL such as `/weekly/{date}`. The home page asks the backend for the current appearance; an archive lists previous appearances. A puzzle can appear in more than one week.
- Progress belongs to the appearance, allowing a fresh attempt when a puzzle is featured again. An open appearance URL continues to show the same puzzle when the featured week changes.
- Weekly appearances are fully free for 28 days from publication. After that, visitors see the grid and selected clues; members see every clue. Daily puzzles require membership.

## Accounts and progress

Visitors can play without an account and keep progress in browser storage on that device. Signed-in users can keep progress in their account across devices; a paid subscription grants access to daily puzzles and restricted clues. Registration and subscription are separate choices.

Sign-in options are Google and one-time email links. One-time credentials are short-lived, single-use, and cleaned up after expiry. Reminder opt-in is separate from sign-in and payment. Sharing puzzle links and completion messages is available to all players.

Google sign-in uses Spring Security OAuth2 login with the `oauth` profile. Email sign-in stores accounts and one-time token hashes in PostgreSQL and creates a browser session after a user confirms the emailed link. Google account records and progress syncing have not been implemented yet.

### PostgreSQL and Flyway

Create a PostgreSQL database named `crosswords` and a user with permission to create tables. Set `DB_URL` (default `jdbc:postgresql://localhost:5432/crosswords`), `DB_USER` (default `crosswords`), and `DB_PASSWORD` in the backend environment. Spring Boot applies the SQL migrations in `backend/src/main/resources/db/migration` at startup. Flyway records applied versions in `flyway_schema_history`; do not edit a migration after it has been applied.

For local email testing, provide an SMTP server such as Mailpit. Set `SMTP_HOST`, `SMTP_PORT`, and `MAIL_FROM`. If the server needs authentication or TLS, also set `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_AUTH=true`, and `SMTP_STARTTLS=true`. Without SMTP configuration the request endpoint returns 503 and sends no email. The link uses `FRONTEND_URL` (default `http://localhost:5173/`).

The repository includes a local-only `compose.yaml` with PostgreSQL and Mailpit. Run `docker compose up -d`, then copy `backend/.env.example` to `backend/.env` and adjust the values for your machine. Spring Boot loads `backend/.env` automatically when started from either the repository root or the `backend` directory, including from an IDE with either working directory. The `.env` file is ignored by Git. The example uses these local settings:

```text
DB_URL=jdbc:postgresql://localhost:55432/crosswords
DB_USER=crosswords
DB_PASSWORD=crosswords_dev_only
SMTP_HOST=localhost
SMTP_PORT=1025
MAIL_FROM=signin@crosswords.local
FRONTEND_URL=http://localhost:5173/
```

Start the backend with `.\gradlew.bat bootRun`, start the frontend with `npm run dev`, and open Mailpit at `http://localhost:8025` to see the one-time link. Mailpit captures messages locally and does not deliver them to real addresses. These Docker credentials are for local development only; use private environment variables in production.

The email flow is `POST /api/auth/email/request` with `{ "email": "reader@example.com" }`, followed by the link's confirmation page and `POST /api/auth/email/verify` with `{ "token": "..." }`. A token expires after 15 minutes, can be used once, and is stored only as a SHA-256 hash. New requests are limited per email; expired tokens are deleted daily. The API contract is in `docs/email-auth-api.yaml`.

### Configure Google sign-in

Create an OAuth web application with Google. For local development, register this redirect URI:

- `http://localhost:8080/login/oauth2/code/google`

Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the backend environment and run with `SPRING_PROFILES_ACTIVE=oauth`. The frontend development server proxies the sign-in start route to Spring Boot; Spring Boot receives the callback directly on port 8080 and redirects back to the frontend. Set `FRONTEND_URL` to the public frontend URL when deploying. Keep credentials out of Git.

## Requirements

- Java 21 or newer
- Node.js 22.12 or newer and npm

## Run the backend

From `backend`, run `./gradlew bootRun` (PowerShell: `.\gradlew.bat bootRun`). Spring Boot listens on <http://localhost:8080>.

## Run the frontend

From `frontend`, run `npm install` followed by `npm run dev`. Vite serves the app at <http://localhost:5173> and proxies `/api` requests to the backend.

## Build and test

- Backend: `./gradlew test build`
- Frontend: `npm run build`
