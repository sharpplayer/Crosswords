CREATE TABLE account_puzzle_progress (
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    puzzle_id UUID NOT NULL REFERENCES crossword_puzzles(id) ON DELETE CASCADE,
    appearance_key VARCHAR(32) NOT NULL,
    state_json TEXT NOT NULL,
    version BIGINT NOT NULL DEFAULT 1,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    PRIMARY KEY (account_id, puzzle_id, appearance_key)
);
