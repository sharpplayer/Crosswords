-- The 2009 source used older NIV wording in Ruth 3:12, while the word bank's
-- version tags are used with Bible Gateway's current translations.
DELETE FROM crossword_word_versions WHERE word = 'KIN' AND version = 'NIV';

INSERT INTO crossword_word_versions (word, version)
SELECT 'KIN', 'KJV'
WHERE NOT EXISTS (
    SELECT 1 FROM crossword_word_versions WHERE word = 'KIN' AND version = 'KJV'
);
