# Crosswords

Starter project with a Spring Boot backend and a React frontend. Puzzle features are not implemented yet.

## Planned puzzle model

The shared puzzle definition has a permanent ID, display name, type, and URL slug. Crossword, jigword, and word search definitions provide their own format-specific data. Player progress is stored separately from the definition.

A crossword definition contains its grid and clues. API responses are built for the current visitor: restricted clue text and solutions are not sent to users without access.

## Publishing and URLs

- A puzzle has a permanent identity-based URL, `/puzzles/{id}/{slug}`. The ID remains authoritative if its name or slug changes.
- A weekly appearance has a URL such as `/weekly/{date}`. The home page asks the backend for the current appearance; an archive lists previous appearances. A puzzle can appear in more than one week.
- Progress belongs to the appearance, allowing a fresh attempt when a puzzle is featured again. An open appearance URL continues to show the same puzzle when the featured week changes.
- Weekly appearances are fully free for 28 days from publication. After that, visitors see the grid and selected clues; members see every clue. Daily puzzles require membership.

## Accounts and progress

Visitors can play without an account and keep progress in browser storage on that device. Signed-in users can keep progress in their account across devices; a paid subscription grants access to daily puzzles and restricted clues. Registration and subscription are separate choices.

Planned sign-in options are Google, Microsoft, and one-time email links or codes. One-time credentials must be short-lived, single-use, and cleaned up after expiry. Reminder opt-in is separate from sign-in and payment. Sharing puzzle links and completion messages is available to all players.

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
