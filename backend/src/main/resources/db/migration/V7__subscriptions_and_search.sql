ALTER TABLE accounts ADD COLUMN subscription_ends_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE accounts ADD COLUMN is_admin BOOLEAN NOT NULL DEFAULT FALSE;

INSERT INTO accounts (id, email, created_at)
SELECT '6b917ff9-b622-4a76-8fde-277b61f5a941', 'computerkraft@gmail.com', CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM accounts WHERE email = 'computerkraft@gmail.com');

UPDATE accounts SET subscription_ends_at = '9999-12-31 23:59:59+00', is_admin = TRUE
WHERE email = 'computerkraft@gmail.com';

ALTER TABLE crossword_puzzles ADD COLUMN created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP;
UPDATE crossword_puzzles SET created_at = updated_at;
CREATE INDEX crossword_puzzles_created_idx ON crossword_puzzles (created_at DESC, id);
CREATE INDEX crossword_puzzles_type_created_idx ON crossword_puzzles (type, created_at DESC, id);
CREATE INDEX puzzle_completions_solver_idx ON puzzle_completions (solver_key, puzzle_id);
