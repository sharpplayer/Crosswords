CREATE TABLE puzzle_likes (
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    puzzle_id UUID NOT NULL REFERENCES crossword_puzzles(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    PRIMARY KEY (account_id, puzzle_id)
);

CREATE INDEX puzzle_likes_puzzle_id_idx ON puzzle_likes (puzzle_id);
