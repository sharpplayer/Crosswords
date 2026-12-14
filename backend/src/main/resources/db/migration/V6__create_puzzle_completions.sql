CREATE TABLE puzzle_completions (
    puzzle_id UUID NOT NULL REFERENCES crossword_puzzles(id) ON DELETE CASCADE,
    solver_key VARCHAR(80) NOT NULL,
    completed_at TIMESTAMP WITH TIME ZONE NOT NULL,
    PRIMARY KEY (puzzle_id, solver_key)
);
