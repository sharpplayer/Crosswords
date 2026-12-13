# Riddle puzzle format

Riddles use the same private import folder and weekly appearance scheduling as crosswords. Set `type` to `riddle` and supply 1 to 50 entries in `riddles`. Each entry has a unique lowercase `id`, one plain-text `clues` item per answer letter, a `wholeClue`, and a private uppercase `answer`.

```json
{
  "id": "b046cc7a-ff56-4a8c-8aba-f0f98f0d29cc",
  "type": "riddle",
  "slug": "example-riddle",
  "title": "Find the word",
  "weeklyDates": ["2026-12-13"],
  "riddles": [{
    "id": "first",
    "clues": ["My first is in CAT and CUP.", "My second is in HAT and PAN.", "My third is in TOP and TEN."],
    "wholeClue": "My whole is a furry friend.",
    "answer": "CAT",
    "archiveClues": [0]
  }],
  "link": {"prompt": "Which family does this animal belong to?", "answer": "FELINE"}
}
```

Omit `link` entirely for a puzzle without a connection. Link answers may contain multiple uppercase words separated by spaces. Optional root `note` supplies instructions.

Uppercase words in letter clues become tappable helper letters: unmarked → in → out. Working marks and answers are saved locally per appearance and puzzle. Answer squares run down beside each riddle and horizontally for the connection.

The API returns `answerLength` for each riddle and `link.wordLengths`, never the private answers. Submit ordered `answers` and, when present, `linkAnswer` to the weekly check endpoint. Completion requires every riddle answer and the connection to be filled and correct. Helper marks are never submitted or required. Case and whitespace are ignored; dots indicate empty boxes.

After 28 days, only zero-based clue indexes in each riddle's optional `archiveClues` remain visible (default: none). Whole clues and the connection prompt remain public. The UI disables answer entry and checking in riddle previews; the backend also rejects direct check requests.

The supplied photo is entered in the ignored local file `backend/puzzles/riddle-1.json`, featured from 13 December 2026. The crossword remains at `/weekly/2026-12-11`. The printed SARAI/ABRAM clue was corrected from “and also” to “but not in” so S is a valid candidate for the intended answer.
