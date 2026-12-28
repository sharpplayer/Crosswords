-- The 2009 word list reflects older NIV wording. Use the current Bible Gateway
-- translation tag for INN.
DELETE FROM crossword_word_versions WHERE word = 'INN' AND version = 'NIV';

INSERT INTO crossword_word_versions (word, version)
SELECT 'INN', 'KJV'
WHERE NOT EXISTS (
    SELECT 1 FROM crossword_word_versions WHERE word = 'INN' AND version = 'KJV'
);
