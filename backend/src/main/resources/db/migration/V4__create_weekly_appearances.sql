CREATE TABLE weekly_appearances (
    starts_on DATE PRIMARY KEY,
    puzzle_id UUID NOT NULL REFERENCES crossword_puzzles(id)
);

CREATE INDEX weekly_appearances_puzzle_id_idx ON weekly_appearances (puzzle_id);
