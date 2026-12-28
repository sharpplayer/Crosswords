# Crosswords

## Mobile Codex control

`tools/mobile_codex.py` runs a small mobile-friendly page that sends instructions to the Codex CLI in this repository. It keeps one Codex session ID locally, so later prompts continue the same conversation. This is a CLI session for this project; it does not inject a message into this desktop chat. The CLI starts without user plugin configuration, so unrelated MCP connections cannot interrupt mobile tasks.

Install and sign in to the Codex CLI on this computer first. Then, in PowerShell from the repository root:

```powershell
.\tools\start-mobile-codex.ps1
```

The script prints a 16-character token without easily confused characters. The page asks for it and keeps it only in that browser tab's session storage. To choose a token yourself, use `-Token 'your-16-character-token'`. By default the server listens at `http://127.0.0.1:8765` for local testing. To reach it from your phone over your private network, start with `.\tools\start-mobile-codex.ps1 -HostAddress <your-computer-private-network-IP>` and open `http://<your-computer-private-network-IP>:8765` on the phone. Do not forward this port directly to the public internet: plain HTTP exposes the token to anyone on the network path. The endpoint grants the authenticated caller the ability to ask Codex to modify this repository. It accepts one job at a time and shows the final answer when it finishes. The React dev server must be running separately for changes to appear in your preview.

Use **Attachments** to select multiple files before sending an instruction (up to 10 files and 20 MiB total per message). Files can also be sent without an instruction. Uploads are saved under the Git-ignored `.mobile-codex-uploads/` directory and their local paths are passed to Codex so it can read them. They remain on disk for follow-up turns and server restarts; delete that directory manually when the files are no longer needed.

Use **New conversation** to start fresh. This clears the saved session, but keeps project files and uploaded files.

Spring Boot and React crossword site with private JSON puzzle import and a playable weekly crossword.

## Private crossword imports

Admins can open `/design` from the pencil icon on the search page. The designer keeps its draft in browser localStorage and downloads a crossword JSON file with **Save JSON**. Copy the downloaded file into the private puzzle import directory to make it available to the backend. A grid with unfinished letters exports without a solution and remains a draft until completed.

Browser puzzle progress and the designer draft each have a separate `:updatedAt` localStorage key. It changes when the saved value changes. Older records receive a timestamp the next time the app saves or opens them; their original edit time cannot be recovered. No automatic expiry is applied yet.

In the designer, click a square to select its Across or Down answer; click it again to switch direction where both exist. Typing advances through that answer, while Backspace clears and moves back. Double click or right click to toggle a block. The block symmetry menu offers none, vertical plus horizontal reflection, 180° rotation, and, for square grids, 90° rotation or 8-way symmetry. **New crossword** resets the whole draft and asks for confirmation when it contains work. Write the selected answer's clue below the grid; the full clue list is collapsible. **Find words** searches only when clicked, using the selected answer's letters and dots for unknown letters (for example `C.T`). Matching words can be placed in that answer.

The designer's word suggestions come from the `tblword` table in the supplied 2009 MySQL Bible dump. Migration V13 imports 13,596 distinct entries containing only A–Z into `crossword_words`; punctuation and numeric entries are excluded because they cannot fit the current crossword grid format. **Find words** queries matching words by length and entered letters. This word table contains no crossword clues.

Migration V14 tags the SQL words as NIV: although that dump defines NIV, NKJV and AV, its verse-word rows use only NIV. It also adds the five alphabetic words unique to `dict.mdb` (EGO, TIREDNESS, TRAY, VIA and XRAY). Migration V15 marks these five as `NONE` (generic), since the MDB has no translation information. For a completed answer already in the bank, the designer shows a version selector and Bible Gateway search icon. A new word defaults to **None (generic)** and shows a plus button to add it with the selected version. The **Translations** panel adds translation codes to the dropdown and saves them in the current browser. A word can have several translation tags; `NONE` is exclusive. For an incomplete answer, the database search icon finds matching words and displays them in a horizontal row. The Bible Gateway link searches its current text, which may differ from the 2009 source.

The 2009 dump uses older NIV wording. For example, Ruth 3:12 includes `KIN`, while the current NIV on Bible Gateway does not. Migration V16 changes KIN's word-bank tag from NIV to KJV so its search version matches the current online edition. Other words from the old dump may need the same review.

To back up the contents of `backend/puzzles/` and the PostgreSQL database to the network backup folder, run `.\tools\backup-puzzles.ps1` from PowerShell. The script copies new and changed puzzle files, including subfolders, without deleting files already in the backup. It also writes a dated `crosswords-db-*.dump` PostgreSQL custom-format archive into the same folder. The database step uses the running Docker Compose PostgreSQL service and checks that `DB_URL` points to that service. It validates the archive before copying it to the network share.

Place crossword JSON files in `backend/puzzles/` when running the backend from `backend` (or `puzzles/` when running from the repository root). Both folders are ignored by Git. Set `PUZZLE_IMPORT_DIR` to an absolute directory path to use the same folder regardless of working directory. The backend creates the folder if needed, imports files at startup, and rescans it every 30 seconds. An admin app can later write validated JSON into this folder.

Each file needs a stable UUID `id`, a `type` (currently `crossword`), a unique lowercase `slug`, a `title`, a `grid` array of equal-length rows (`.` for an empty square and `#` for a block), and `clues.across` and `clues.down` objects keyed by printed clue numbers. Every numbered entry in the grid must have a nonempty clue. A completed `solution` array is optional while entering a puzzle; when supplied, it must have the same shape as the grid, with uppercase answer letters and matching `#` blocks. A puzzle needs a solution before the app can check answers or reveal them. For example:

```json
{
  "id": "5bd51944-8d02-45ce-b075-0f887416138d",
  "type": "crossword",
  "slug": "sample-crossword",
  "title": "Sample Crossword",
  "weeklyDates": ["2026-12-11"],
  "archiveClues": {"across": [1], "down": [2]},
  "grid": ["...", ".#.", "..."],
  "solution": ["CAT", "A#O", "TEN"],
  "clues": {
    "across": {"1": "First clue", "3": "Second clue"},
    "down": {"1": "First down clue", "2": "Second down clue"}
  }
}
```

Optional `note` at the puzzle root supplies puzzle instructions before the UI advice. Optional `clues.note` supplies guidance above the Across/Down lists. Both are plain-text strings, support line breaks (`\n` in JSON), and remain visible in archived previews. Omit them or use an empty string when no guidance is needed. For example, use `"note": "Fill in the grid like a regular crossword."` at the root and `"note": "All answers are from NIV"` inside `clues`.

Imports update existing records by ID when the JSON changes. Invalid files are skipped and logged, leaving the last valid database version intact. Removing a file does not delete its database record. The attached crossword has been entered locally as `backend/puzzles/crossword-1.json`; that file is ignored by Git and now includes its completed grid.

New puzzle IDs start under test. In puzzle search, admins and testers can choose **Under test** to find and play them. Admins can grant or remove tester access for an existing account using **Manage tester access**. Check **Released** next to the preview eye to make a puzzle available in released search results and eligible for any scheduled weekly appearance. Uncheck it to return the puzzle to testing. Reimporting a puzzle preserves its release status.

`weeklyDates` publishes appearances separately from the puzzle definition. The first crossword is scheduled for 11 December 2026. Each date is unique across puzzles and gives a stable `/weekly/{date}` URL, so a puzzle can return in another week with separate progress later. Removing a date from JSON does not erase a published appearance; an existing date cannot be assigned to a different puzzle by another file. `GET /api/featured/weekly` returns the latest appearance started in the past seven days, using `Europe/London` by default (`WEEKLY_ZONE` changes this). Its response contains the appearance date, puzzle ID, title, type, slug, and weekly URL, but no clues or solution. See `docs/weekly-puzzle-api.yaml` for the response contract.

The frontend calculates the printed numbers from `grid`: scan cells left to right, top to bottom; number a white cell when it starts a horizontal or vertical answer of at least two cells. The same number belongs to both directions when both start at that cell. The importer also uses this rule to check clue numbers. The home page loads the current weekly appearance and its playable grid and clues. Entries are saved in browser storage under the appearance date. The server checks a completed grid without sending the solution to the browser. After 28 days, visitors without an active subscription receive the grid and only the clue text listed in `archiveClues`; other clue values are null. Subscribers receive full clues. Subscription billing is not implemented yet.

## Riddle puzzles

The importer also supports `type: "riddle"`, with one or more letter riddles and an optional connection. See [the riddle format](docs/riddle-puzzles.md) for definitions, helper marks, completion rules, and archive behavior.

## Story puzzles

`type: "story"` combines the crossword grid with selectable blanks inside story sentences and highlighted letters to arrange into character names. See [the story format](docs/story-puzzles.md). The local schedule is Christmas Story on 13 December 2026, the riddle on 6 December, and the original crossword on 29 November.

## Puzzle library search

Accounts have a nullable `subscription_ends_at` timestamp and an `is_admin` flag (false by default). A subscription is active only while its end timestamp is in the future. Migration V7 creates or updates `computerkraft@gmail.com` with admin access and an end timestamp of `9999-12-31T23:59:59Z`. Permissions are read from the database on each request, so changes apply to existing sessions. Verified Google sign-ins and email sign-ins use the same account.

Subscribers, admins and testers see a search icon in the header linking to `/search`. `GET /api/puzzles` accepts `name` (case-insensitive literal contains), `type` (`crossword`, `story`, `riddle`, `wordsearch`, `tangle`), `completed` (`all`, `yes`, `no`, relative to the current account), `sort` (`recent`, `likes`, `incomplete`), zero-based `page`, and `size` (1–100, default 20). Admins and testers can request `underTest=true`. Results include titles and direct `/puzzles/{id}` links. Only admins receive like and completion totals. Incomplete sorting puts unfinished puzzles first, then sorts by creation date. Completion history belongs to the signed-in account; earlier anonymous completions are not transferred on sign-in.

`GET /api/puzzles/{id}` and `POST /api/puzzles/{id}/check` support puzzles with or without a weekly appearance. Admins can access both release states. Subscribers can access released puzzles and testers can access puzzles under test. Subscribers also receive full archived weekly clues. Solutions remain private. Search uses a stable creation timestamp, backfilled from the last update time for existing puzzles; subsequent imports preserve it. Indexes cover type/date ordering and account completion lookups, alongside the existing puzzle like/completion indexes. PostgreSQL migration V8 enables `pg_trgm` and adds a GIN index for name substring searches; the migration database user needs permission to install that extension.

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

Signed-in users can like or unlike each puzzle. The button shows only their own state; like counts are private and can support future search ordering. Likes follow the puzzle across weekly appearances. See [puzzle likes](docs/puzzle-likes.md) for storage and API details.

Visitors can play without an account and keep progress in browser storage on that device. Signed-in users can keep progress in their account across devices; a paid subscription grants access to daily puzzles and restricted clues. Registration and subscription are separate choices.

Sign-in options are Google and one-time email links. One-time credentials are short-lived, single-use, and cleaned up after expiry. Reminder opt-in is separate from sign-in and payment. Sharing puzzle links and completion messages is available to all players.

Google sign-in uses Spring Security OAuth2 login with the `oauth` profile. Email sign-in stores accounts and one-time token hashes in PostgreSQL and creates a browser session after a user confirms the emailed link. Puzzle likes resolve Google users with verified email addresses to stored accounts. Signed-in puzzle progress is saved to the account after a short pause in editing. Each appearance has its own versioned progress record. A completed record keeps only its completion marker and version; its in-progress JSON is null. The completing device retains its finished entries in browser storage, while another device receives the completion state without the filled grid. Retrying the puzzle saves a new in-progress state. If a device has different progress from the account copy, the player chooses whether to use the account copy or replace it with the device copy; neither is merged automatically. The client checks for newer progress when the window regains focus, and stale writes receive a conflict response from the API.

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

### Jigsaw puzzle files

Add a JSON file in `backend/puzzles` with `type: "jigsaw"`, an `id`, `slug`, `title`, a `solution` array, and `clues.across`. The solution is a rectangle of uppercase letters and `#` blocks; both dimensions must be multiples of three. Each key in `clues.across` is a one-based grid row number; include a clue group for each row containing an across word of at least two letters. Add `weeklyDates` to schedule it, or mark it for testing through the existing puzzle workflow. The server divides the solution into shuffled 3×3 pieces and checks their placement without sending the solved grid. Bible references in clue text are clickable for admins.

```json
{
  "id": "00000000-0000-4000-8000-000000000001",
  "type": "jigsaw",
  "slug": "sample-jigsaw",
  "title": "Sample Jigsaw",
  "solution": ["ABCDEF", "GHIJKL", "MNOPQR"],
  "clues": { "across": { "1": "First row", "2": "Second row", "3": "Third row" } }
}
```

- Backend: `./gradlew test build`
- Frontend: `npm run build`

## Unattended backend restart (Windows)

Run `powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\restart-backend.ps1` from the repository root, or ask mobile Codex to run it after backend changes. Java 21+, the configured database, and the backend environment must be available. On the first run, stop any backend launched manually or from your IDE; the script refuses to kill an untracked process occupying the port.

The script runs Gradle tests and builds the executable JAR before stopping the existing managed backend. It launches Java in a hidden background process from `backend`, preserving the normal `.env` and puzzle-directory behavior. It verifies that the new process owns the port and that `/api/account/providers` responds successfully. Use `-Port 8080` and `-StartupTimeoutSeconds 90` to override the defaults. This probe verifies HTTP startup, not every database or application operation.

Process identity, versioned JARs, and logs are stored in the Git-ignored `.backend-runtime` directory. Concurrent restarts are rejected. If startup fails, the previous JAR is restarted when available, and the script still reports failure. Database migrations are not rolled back; incompatible schema changes can prevent recovery. Releases and logs are retained for diagnosis and require occasional manual cleanup while the backend is stopped.

The background process can outlive the script on Windows, but this is not a Windows service: it does not provide restart after crashes, sign-out, or reboot. The host must remain awake. Codex permissions or process cleanup imposed by its execution host may also prevent a persistent launch; verify the first restart through the mobile runner before relying on unattended operation. A Windows service or persistent supervisor can be added if those guarantees are needed.
