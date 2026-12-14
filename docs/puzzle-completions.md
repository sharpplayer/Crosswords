# Puzzle completions

Successful answer checks record completions for crosswords, stories and riddles. Incorrect, incomplete, malformed, future and archived checks do not record a completion. The database unique key makes retries idempotent and attaches completions to the permanent puzzle ID across weekly appearances.

Signed-in solvers are identified by a SHA-256 digest of their normalized verified account email, shared across email and Google sign-in. Guests use a year-long, HttpOnly, SameSite=Lax browser cookie. Counts are approximate: clearing cookies, using another browser, or moving from guest to signed-in play can produce another completion. They are not a fraud-resistant count of unique people. Previous solves are not backfilled.

The successful check response includes `completionCount`, the total recorded for that puzzle. The success dialog offers Share success, Copy message and Close. Closing leaves the solved puzzle in place. Facebook may discard native share text; Copy message provides a success message and puzzle link for manual pasting. No answers are included and nothing is posted automatically.
