# Puzzle likes

Signed-in users can like and unlike any puzzle. The UI shows only their own Like / Liked state, never a count. Likes attach to the permanent puzzle ID, so weekly repeats share a like.

`puzzle_likes` stores `account_id`, `puzzle_id`, and `created_at`. Its composite primary key prevents duplicate likes, and an index on `puzzle_id` supports future search ordering by aggregate counts. Counts are calculated from these rows when needed; no separate counter is stored or exposed.

- `GET /api/puzzles/{id}/like` returns `{liked, csrfToken, csrfHeader}` for the current session. Send the supplied CSRF header on mutations.
- `PUT /api/puzzles/{id}/like` sets the like; `DELETE` removes it. Both return only `{liked}` and are idempotent.
- Authentication comes from the session, never a client-supplied account ID. Missing authentication returns 401; mutations without a valid CSRF token return 403. Unknown puzzles return 404.

Email sessions use their account ID. Google sessions must have a verified email; that normalized email resolves or creates the same account used by email sign-in. This keeps likes consistent between those sign-in methods. Neither totals nor other users' likes are returned.

Future most-liked search can left-join `SELECT puzzle_id, COUNT(*) FROM puzzle_likes GROUP BY puzzle_id` and order by the count, using zero for puzzles without likes and a stable secondary ordering. Search itself is not yet implemented.
