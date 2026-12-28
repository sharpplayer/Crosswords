"""Standardize Bible book abbreviations in the local puzzle JSON files.

Run from the repository root: python tools/standardize-bible-references.py
"""

import re
from pathlib import Path


PUZZLES = Path(__file__).resolve().parents[1] / "backend" / "puzzles"
ALIASES = {
    "Ex": "Exod", "Mat": "Matt", "Psa": "Ps", "Pro": "Prov",
    "Pr": "Prov", "Est": "Esth", "Es": "Esth",
    "James": "Jas",
    "1 Kings": "1 Kgs", "2 Kings": "2 Kgs",
}
REFERENCE = re.compile(
    r"(?P<book>(?:[1-3] )?[A-Za-z]+)\.?\s+(?P<verse>\d{1,3}:\d{1,3})"
)


def standardize(match):
    book = match.group("book")
    return f"{ALIASES.get(book, book)} {match.group('verse')}"


for path in sorted(PUZZLES.glob("*.json")):
    original = path.read_text(encoding="utf-8")
    updated = REFERENCE.sub(standardize, original)
    if updated != original:
        path.write_text(updated, encoding="utf-8", newline="")
        print(path.name)
