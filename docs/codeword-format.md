# Codeword puzzle format

Add a JSON file to `backend/puzzles`. The importer accepts `type: "codeword"` with these fields:

| Field | Meaning |
| --- | --- |
| `id`, `slug`, `title` | Same identifiers as other puzzle types |
| `weeklyDates` | Optional release dates |
| `grid` | Rectangular rows of integers; `0` is a black square, `1` through `26` are cipher numbers. Every number must occur at least once. |
| `alphabet` | Exactly 26 distinct uppercase letters. Character 1 is the answer for number 1, and so on. This is kept on the server. |
| `hints` | Three distinct numbers to reveal. The public puzzle response includes these three numbers and their letters; the interface reveals each badge when clicked. |
| `verse` | One or more equal-width uppercase rows. Aim for 15 squares per row. The designer pads shorter lines with blocks. `#` is a black square; all other characters are the answer, kept on the server. |

The playable grid and key start empty. A letter entered for a number appears at every matching grid position. The mystery verse shows the corresponding cipher number in each letter box but never fills automatically. Checking requires all 26 key letters and all verse letters; the grid is derived from the key and is not stored as a separate answer.
