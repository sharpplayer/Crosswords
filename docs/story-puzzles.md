# Story puzzles

`type: "story"` reuses the crossword grid, solution, clues and weekly scheduling fields. Add:

- `story`: an array of sentences with references such as `(1A)` and `(2D)`. Every entry must occur in the story. The UI replaces references with selectable blanks showing the current grid letters.
- `highlightedCells`: unique zero-based `row-column` keys, in extraction order.
- `characterAnswers`: uppercase character names, one word per answer group. Their combined letters must exactly match the highlighted solution letters.

The public API exposes `story`, `highlightedCells` and `characterLengths`, never `solution` or `characterAnswers`. Check requests include both grid `rows` and character `answers`. Both stages must be correct to complete the puzzle. Archived previews omit the story and retain the existing selected-clue policy.

The grid and story blanks share selection and input. Extracted tiles track their source cells, including repeated letters and later edits. Tap available tiles to fill the next answer square; tap placed tiles to return them. Progress is saved locally, and Retry clears both stages.

The local Christmas puzzle is in `backend/puzzles/story-1.json` (ignored by Git). The transcription corrects the printed SHEEP and SAD references and adds the missing EGO blank to the sentence about Herod's throne. Highlighted cells are reconstructed from the solution photograph and checked against ANNA and SIMEON.
