ALTER TABLE account_puzzle_progress ADD COLUMN completed BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE account_puzzle_progress ALTER COLUMN state_json DROP NOT NULL;
